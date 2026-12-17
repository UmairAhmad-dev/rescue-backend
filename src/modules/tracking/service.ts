import {z} from "zod";
import type {Pool,PoolClient} from "pg";
import {access,coords,snapshot,transaction,conflict,denied,type Context,type Identity} from "./access.js";
import {coord,LocalOSRM,remaining,RouteCache,type Road,type RoutingPort} from "./routing.js";

export const sample=z.strictObject({
  assignmentId:z.guid(),sequence:z.string().regex(/^(0|[1-9]\d{0,18})$/).refine(n=>/^\d{1,19}$/.test(n)&&BigInt(n)<=9223372036854775807n),
  point:z.strictObject({type:z.literal("Point"),coordinates:coord}),
  capturedAt:z.iso.datetime().transform(v=>new Date(v)),
  accuracyM:z.number().min(0).max(100000).optional(),speedMps:z.number().min(0).max(150).optional()
});

export async function estimate(db:Pool|PoolClient,c:Context){
  const {row:r}=c;
  const route=(await db.query(`SELECT provider,polyline,"distanceM","durationS","etaAt","calculatedAt" AS "asOf","expiresAt",degraded
    FROM "RouteEstimate" WHERE "missionId"=$1 AND leg=$2 AND "targetRevision"=$3 AND "sourcePositionId"=$4`,
    [r.id,c.leg,c.revision,r.pid])).rows[0];
  const usable=route&&!route.degraded&&route.expiresAt.getTime()>Date.now()&&snapshot(c).freshness==="LIVE";
  return {leg:c.leg,version:r.trackingVersion,provider:route?.provider??null,asOf:route?.asOf??null,
    degraded:!usable,polyline:usable?route.polyline:null,distanceM:usable?route.distanceM:null,
    durationS:usable?route.durationS:null,estimatedArrivalAt:usable?route.etaAt:null};
}

export class Tracking {
  private cache:RouteCache;
  private pending=new Map<string,()=>Promise<void>>();
  private running=new Set<string>();
  readonly simulations=new Set<string>();
  changed=()=>{};
  constructor(readonly pool:Pool,provider:RoutingPort=new LocalOSRM()){this.cache=new RouteCache(provider)}

  async ingest(id:string,user:Identity,body:unknown,road?:Road){
    const fix=sample.parse(body);
    const result=await transaction(this.pool,async tx=>{
      const c=await access(tx,id,user,true);
      const {row,crew}=c;
      if(!crew?.isTrackingSource||crew.id!==fix.assignmentId||this.simulations.has(id)!==!!road)throw denied();
      if(fix.capturedAt<crew.startedAt||fix.capturedAt.getTime()>Date.now()+5000)throw conflict();
      const [lon,lat]=fix.point.coordinates;
      const args=[crew.id,fix.sequence,lon,lat,fix.capturedAt,fix.speedMps??null,fix.accuracyM??null,road?"SIMULATOR":"PHONE"];
      const old=(await tx.query(`SELECT id,"receivedAt",ST_Equals(point,ST_SetSRID(ST_MakePoint($3,$4),4326))
        AND "capturedAt"=$5 AND "speedMps" IS NOT DISTINCT FROM $6 AND "accuracyM" IS NOT DISTINCT FROM $7
        AND source=$8 AS identical FROM "Position" WHERE "assignmentId"=$1 AND sequence=$2`,args)).rows[0];
      if(old){
        if(!old.identical)throw conflict();
        return {duplicate:true,current:row.pid===old.id,receivedAt:old.receivedAt,version:row.trackingVersion};
      }
      const record=(await tx.query(`INSERT INTO "Position"(id,"assignmentId",sequence,point,"capturedAt","speedMps","accuracyM",source)
        VALUES(gen_random_uuid(),$1,$2,ST_SetSRID(ST_MakePoint($3,$4),4326),$5,$6,$7,$8) RETURNING id,"receivedAt"`,args)).rows[0];
      const current=!row.pid||(fix.capturedAt>row.capturedAt&&BigInt(fix.sequence)>BigInt(row.sequence));
      let version=row.trackingVersion;
      if(current)version=(await tx.query(`UPDATE "Vehicle" v SET "currentPositionId"=p.id,"currentPoint"=p.point,
        "observedAt"=p."capturedAt","trackingVersion"="trackingVersion"+1 FROM "Position" p WHERE v.id=$1 AND p.id=$2
        RETURNING "trackingVersion"`,[row.vehicleId,record.id])).rows[0].trackingVersion;
      return {duplicate:false,current,version,receivedAt:record.receivedAt};
    });
    if(result.current&&!result.duplicate){
      this.changed();
      this.schedule(id,user,road);
    }
    return {sequence:fix.sequence,...result};
  }

  schedule(id:string,user:Identity,road?:Road){
    this.pending.set(id,async()=>{
      const c=await access(this.pool,id,user);
      if(!c.staff||!c.target||!coords(c)||snapshot(c).freshness!=="LIVE"||["AT_SCENE","AT_HOSPITAL"].includes(c.row.state))return;
      let path:Road|null=null;
      try{path=road??await this.cache.get(id+":"+c.revision,coords(c)!,c.target.coordinates)}catch{ /* save degraded state */ }
      await transaction(this.pool,async tx=>{
        const fresh=await access(tx,id,user,true);
        if(fresh.row.pid!==c.row.pid||fresh.revision!==c.revision)return;
        const metrics=path?remaining(path,coords(c)!):null;
        await tx.query(`INSERT INTO "RouteEstimate"(id,"missionId","missionVersion","targetRevision",leg,"sourcePositionId",
          origin,target,provider,polyline,"distanceM","durationS","etaAt",degraded,"expiresAt")
          SELECT gen_random_uuid(),$1,$2,$3,$4,p.id,p.point,ST_SetSRID(ST_GeomFromGeoJSON($6::text),4326),
            $7,$8::jsonb,$9,$10::int,now()+$10::int*interval '1 second',$11,now()+interval '30 seconds'
          FROM "Position" p WHERE p.id=$5
          ON CONFLICT ("missionId",leg) DO UPDATE SET
          ("missionVersion","targetRevision","sourcePositionId",origin,target,provider,polyline,"distanceM","durationS","etaAt",degraded,"calculatedAt","expiresAt")
          =(excluded."missionVersion",excluded."targetRevision",excluded."sourcePositionId",excluded.origin,excluded.target,excluded.provider,
          excluded.polyline,excluded."distanceM",excluded."durationS",excluded."etaAt",excluded.degraded,now(),excluded."expiresAt")`,
          [id,c.row.version,c.revision,c.leg,c.row.pid,JSON.stringify(c.target),road?"OSRM_FIXTURE":"OSRM",
            path?JSON.stringify({type:"LineString",coordinates:path.line}):null,metrics?.distanceM,metrics?.durationS,!path]);
      });
      this.changed();
    });
    if(!this.running.has(id))void this.drain(id);
  }
  private async drain(id:string){
    this.running.add(id);
    while(this.pending.has(id)){
      const next=this.pending.get(id)!;
      this.pending.delete(id);
      try{await next()}catch(e){
        if(!(e instanceof Error&&"status" in e))console.warn("Tracking estimate skipped",(e as {code?:string}).code??"unavailable");
      }
    }
    this.running.delete(id);
  }
}

export async function prune(pool:Pool,days:number){
  return pool.query(`DELETE FROM "Position" WHERE id IN (
    SELECT p.id FROM "Position" p JOIN "Assignment" a ON a.id=p."assignmentId"
    JOIN "Mission" m ON m.id=a."missionId" JOIN "Incident" i ON i.id=m."incidentId"
    WHERE COALESCE(m."endedAt",i."closedAt") < now()-$1::int*interval '1 day'
      AND NOT EXISTS(SELECT FROM "Vehicle" WHERE "currentPositionId"=p.id)
    ORDER BY p."receivedAt" LIMIT 2000)`,[days]);
}
