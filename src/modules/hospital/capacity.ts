import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { capacityInput } from "./hospital.validation.js";
import { ApiError } from "../../platform/http/errors.js";

export async function history(tx: PoolClient,h: string,limit: number) {
  return (await tx.query(`SELECT c.revision, c."emergencyStatus", c."recordedAt" AS "updatedAt",
    json_agg(json_build_object('departmentId',b."departmentId",'name',d.name,
      'totalBeds',b."totalBeds",'freeBeds',b."freeBeds") ORDER BY d.name) beds
    FROM "CapacityUpdate" c JOIN "BedCount" b ON b."updateId"=c.id
    JOIN "Department" d ON d.id=b."departmentId" AND d."hospitalId"=c."hospitalId"
    WHERE c."hospitalId"=$1 GROUP BY c.id ORDER BY c.revision DESC LIMIT $2`,[h,limit])).rows;
}

export async function departments(tx: PoolClient,h: string) {
  return (await tx.query<{id:string;name:string;specialty:string;totalBeds:number}>(
    'SELECT id,name,specialty,"totalBeds" FROM "Department" WHERE "hospitalId"=$1 AND "retiredAt" IS NULL ORDER BY name',[h])).rows;
}

export async function current(tx: PoolClient,h: string) {
  const [snapshot] = await history(tx,h,1);
  const rows = (await departments(tx,h)).map(d => {
    const count = snapshot?.beds.find((b:typeof d & {departmentId:string}) =>
      b.departmentId===d.id && b.totalBeds===d.totalBeds);
    return {...d, freeBeds:count?.freeBeds ?? null};
  });
  const advisory = (await tx.query('SELECT reason,"startedAt" FROM "Advisory" WHERE "hospitalId"=$1 AND "clearedAt" IS NULL',[h])).rows[0];
  const updatedAt = rows.some(d=>d.freeBeds===null) || !rows.length ? null : snapshot?.updatedAt;
  return {departments:rows,capacityRevision:snapshot?.revision ?? 0,updatedAt,
    reminderDue:!updatedAt || Date.now()-updatedAt.getTime()>=7200000,
    oldData:updatedAt ? Date.now()-updatedAt.getTime()>14400000 : null,
    emergencyStatus:snapshot?.emergencyStatus ?? null,busy:!!advisory,reason:advisory?.reason};
}

// Caller holds the hospital version lock throughout this transaction.
export async function saveCapacity(tx:PoolClient,h:string,actor:string,body:unknown) {
  const input = capacityInput.parse(body);
  const areas = await departments(tx,h);
  if (areas.length!==input.beds.length || input.beds.some(b=>
    !areas.some(d=>d.id===b.departmentId && b.freeBeds<=d.totalBeds))) {
    throw new ApiError(422,"BED_RANGE","Provide each department once and keep available beds within capacity.");
  }
  const id=randomUUID();
  const {rows:[saved]}=await tx.query(`INSERT INTO "CapacityUpdate"(id,"hospitalId","authorId","emergencyStatus",revision)
    SELECT $1,$2,$3,$4,coalesce(max(revision),0)+1 FROM "CapacityUpdate" WHERE "hospitalId"=$2
    RETURNING revision AS "capacityRevision","recordedAt" AS "updatedAt"`,[id,h,actor,input.emergencyStatus]);
  for(const b of input.beds) {
    await tx.query(`INSERT INTO "BedCount"(id,"updateId","departmentId","totalBeds","freeBeds")
      SELECT $1,$2,id,"totalBeds",$3 FROM "Department" WHERE id=$4 AND "hospitalId"=$5`,
      [randomUUID(),id,b.freeBeds,b.departmentId,h]);
  }
  return saved;
}
