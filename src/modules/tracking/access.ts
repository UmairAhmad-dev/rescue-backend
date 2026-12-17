import type {Pool,PoolClient} from "pg";
import {ApiError} from "../../platform/http/errors.js";
import {createHash} from "node:crypto";
import type {XY} from "./routing.js";

export type Identity={sub:string;sid:string};
export const unavailable=()=>new ApiError(404,"NOT_FOUND","Tracking unavailable.");
export const denied=()=>new ApiError(403,"FORBIDDEN","Tracking access denied.");
export const conflict=()=>new ApiError(409,"CONFLICT","Tracking state changed. Refresh before retrying.");
export const active=`i.state NOT IN ('CLOSED','CANCELLED') AND i."closedAt" IS NULL
 AND m.state NOT IN ('COMPLETED','CANCELLED','BREAKDOWN','HANDOVER_DONE') AND m."endedAt" IS NULL`;

export async function transaction<T>(pool:Pool,fn:(tx:PoolClient)=>Promise<T>){
  const tx=await pool.connect();
  try{
    await tx.query("BEGIN");
    await tx.query("SET LOCAL lock_timeout='2s'");
    const data=await fn(tx);
    await tx.query("COMMIT");
    return data;
  }catch(e){await tx.query("ROLLBACK");throw e}finally{tx.release()}
}

export async function valid(db:Pool|PoolClient,user:Identity){
  return !!(await db.query(`SELECT FROM "Session" s JOIN "User" u ON u.id=s."userId"
    WHERE s.id=$1 AND u.id=$2 AND u."disabledAt" IS NULL AND s."expiresAt">now()
    AND s."lastActiveAt">now()-interval '30 minutes' AND s."revokedAt" IS NULL`,[user.sid,user.sub])).rowCount;
}

export const granted=`g."endedAt" IS NULL AND g."grantedAt"<=now() AND g."userId"=$1`;
export const scope=`SELECT m.id FROM "Mission" m JOIN "Incident" i ON i.id=m."incidentId"
  JOIN "RoleGrant" g ON g.id=i."dispatcherId" AND g."stationId"=i."stationId"
  WHERE ${active} AND ${granted} AND g.role='DISPATCHER'`;

export async function access(db:Pool|PoolClient,id:string,user:Identity,lock=false){
  if(!await valid(db,user))throw denied();
  const row=(await db.query(`SELECT m.id,m."vehicleId",m."incidentId",m."destinationId",m.state,m.version,
    i."stationId",i."dispatcherId",i."requesterId",i."reportedAt",i.type,i.address,
    ST_AsGeoJSON(i.point)::json AS scene,ST_AsGeoJSON(h.point)::json AS hospital,h.address AS "hospitalAddress",
    v.code,v.kind,v.state AS "vehicleState",v."trackingVersion",p.id AS pid,p.sequence,p.source,p."speedMps",
    p."capturedAt",ST_AsGeoJSON(p.point)::json AS point
    FROM "Mission" m JOIN "Incident" i ON i.id=m."incidentId" JOIN "Vehicle" v ON v.id=m."vehicleId"
    LEFT JOIN "Hospital" h ON h.id=m."destinationId"
    LEFT JOIN "Position" p ON p.id=v."currentPositionId" AND EXISTS(SELECT FROM "Assignment" a WHERE a.id=p."assignmentId"
      AND a."missionId"=m.id AND a."endedAt" IS NULL AND a."isTrackingSource")
    WHERE m.id=$1 AND ${active} ${lock?'FOR UPDATE OF i,m,v':''}`,[id])).rows[0];
  if(!row)throw unavailable();
  const grants=(await db.query(`SELECT g.role,g.id FROM "RoleGrant" g WHERE ${granted} AND (
    (g.role='DISPATCHER' AND g.id=$2 AND g."stationId"=$3)
    OR (g.role='CITIZEN' AND EXISTS(SELECT FROM "Citizen" c WHERE c.id=$4 AND c."userId"=g."userId"))
    OR (g.role IN ('HOSPITAL_ADMIN','HOSPITAL_STAFF') AND g."hospitalId"=$5 AND $6='PATIENT_LOADED'
       AND EXISTS(SELECT FROM "Handover" t WHERE t."missionId"=$7 AND t."hospitalId"=g."hospitalId"
          AND t.state IN ('SENT','ACKNOWLEDGED') AND t."arrivedAt" IS NULL AND t."completedAt" IS NULL))
    OR g.role='CREW') ${lock?'FOR SHARE OF g':''}`,
    [user.sub,row.dispatcherId,row.stationId,row.requesterId,row.destinationId,row.state,id])).rows;
  const crew=(await db.query(`SELECT a.id,a."isTrackingSource",a."startedAt" FROM "Assignment" a
    WHERE a."missionId"=$1 AND a."crewId"=ANY($2::uuid[]) AND a."endedAt" IS NULL AND a."startedAt"<=now()
    ORDER BY a."isTrackingSource" DESC,a."startedAt" DESC LIMIT 1 ${lock?'FOR SHARE OF a':''}`,
    [id,grants.filter(g=>g.role==="CREW").map(g=>g.id)])).rows[0];
  const dispatcher=grants.some(g=>g.role==="DISPATCHER");
  if(!dispatcher&&!crew&&!grants.some(g=>g.role!=="CREW"))throw unavailable();
  const leg=["PATIENT_LOADED","AT_HOSPITAL"].includes(row.state)?"HOSPITAL":"SCENE";
  const target=leg==="SCENE"?row.scene:row.hospital;
  const revision=createHash("sha256").update(JSON.stringify([id,row.version,leg,row.destinationId,target])).digest("hex");
  return {row,crew,dispatcher,leg,target,revision,staff:!!crew||dispatcher};
}
export type Context=Awaited<ReturnType<typeof access>>;
export function freshness(age:number|null){
  return age===null?"UNKNOWN":age>180?"OFFLINE":age>90?"STALE":"LIVE";
}
export function snapshot(c:Context,now=Date.now()){
  const r=c.row;
  const age=r.capturedAt?Math.max(0,(now-r.capturedAt.getTime())/1000):null;
  return {missionId:r.id,missionVersion:r.version,point:r.point??null,capturedAt:r.capturedAt,sequence:r.sequence,
    version:r.trackingVersion,ageSeconds:age,freshness:freshness(age),serverTime:new Date(now),
    ...(c.staff?{speedMps:r.speedMps}: {})};
}
export function destination(c:Context){
  if(!c.crew)throw denied();
  return {missionId:c.row.id,assignmentId:c.crew.id,destinationVersion:c.revision,leg:c.leg,
    point:c.target,address:c.leg==="SCENE"?c.row.address:c.row.hospitalAddress,
    navigationRequired:!!c.target&&!["AT_SCENE","AT_HOSPITAL"].includes(c.row.state)};
}
export function coords(c:Context):XY|null{return c.row.point?.coordinates??null}
