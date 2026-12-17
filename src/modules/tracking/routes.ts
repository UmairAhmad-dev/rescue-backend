import type {Request,RequestHandler,Router} from "express";
import type {Pool} from "pg";
import {z} from "zod";
import {access,conflict,denied,destination,freshness,scope,snapshot,transaction,unavailable,type Identity} from "./access.js";
import {estimate,prune,Tracking} from "./service.js";
import {trackingLive} from "./live.js";
import {enabled,Simulator} from "./simulator.js";
import {ApiError} from "../../platform/http/errors.js";

const limit=z.coerce.number().int().min(1).max(100).default(50);
const uuid=z.guid();
const id=(req:Request)=>uuid.parse(req.params.id);
export function trackingRoutes(router:Router,auth:RequestHandler,pool:Pool,secret:string){
  const service=new Tracking(pool),sim=new Simulator(service),live=trackingLive(service,secret);
  const days=z.coerce.number().int().min(1).max(3650).default(30).parse(process.env.TRACKING_RETENTION_DAYS);
  const rates=new Map<string,{until:number;count:number}>();
  const maintenance=setInterval(()=>{
    void prune(pool,days).catch(()=>console.warn("Tracking retention deferred"));
    rates.clear();
  },3600000);
  maintenance.unref();
  function handle(fn:(req:Request,user:Identity)=>Promise<unknown>):RequestHandler{
    return async(req,res)=>{res.json({data:await fn(req,res.locals.identity)})};
  }
  const base="/missions/:id";
  router.post(base+"/positions",auth,handle(async(req,user)=>{
    let rate=rates.get(user.sub);
    if(!rate||rate.until<=Date.now()){
      rate={until:Date.now()+60000,count:0};rates.set(user.sub,rate);
    }
    if(++rate.count>120)throw new ApiError(429,"RATE_LIMIT","Retry after the current minute.");
    return service.ingest(id(req),user,req.body);
  }));
  router.get(base+"/tracking",auth,handle(async(req,user)=>{
    const c=await access(pool,id(req),user);
    return {...snapshot(c),etaSeconds:(await estimate(pool,c)).durationS};
  }));
  router.get(base+"/destination",auth,handle(async(req,user)=>destination(await access(pool,id(req),user))));
  router.post(base+"/destination/ack",auth,handle((req,user)=>transaction(pool,async tx=>{
    const body=z.strictObject({assignmentId:uuid,destinationVersion:z.string().length(64)}).parse(req.body);
    const c=await access(tx,id(req),user,true);
    if(!c.crew||!c.target)throw denied();
    if(c.crew.id!==body.assignmentId||body.destinationVersion!==c.revision)throw conflict();
    const key=c.crew.id+":"+c.revision;
    await tx.query(`INSERT INTO "RequestReceipt"(id,"actorId",operation,key,"bodyHash","resultId")
      VALUES(gen_random_uuid(),$1,'tracking.destination',$2,$3,$4) ON CONFLICT DO NOTHING`,[user.sub,key,c.revision,id(req)]);
    const receipt=await tx.query(`SELECT "createdAt" FROM "RequestReceipt" WHERE "actorId"=$1 AND operation='tracking.destination' AND key=$2`,[user.sub,key]);
    return {receivedAt:receipt.rows[0].createdAt,destinationVersion:c.revision};
  })));
  router.get(base+"/route",auth,handle(async(req,user)=>{
    const c=await access(pool,id(req),user);
    if(!c.staff)throw denied();
    if(req.query.leg&&z.enum(["scene","hospital"]).parse(req.query.leg).toUpperCase()!==c.leg)throw conflict();
    const result=await estimate(pool,c);
    if(result.degraded&&c.row.source==="PHONE"&&(!result.asOf||Date.now()-result.asOf.getTime()>5000))service.schedule(id(req),user);
    return result;
  }));
  router.get(base+"/positions",auth,handle((req,user)=>transaction(pool,async tx=>{
    const c=await access(tx,id(req),user,true);
    if(!c.staff)throw denied();
    const query=z.strictObject({from:z.iso.datetime().optional(),to:z.iso.datetime().optional(),limit,cursor:z.string().max(100).optional()}).parse(req.query);
    const cursor=query.cursor?z.tuple([z.iso.datetime(),uuid]).parse(query.cursor.split("|")):null;
    const rows=(await tx.query(`SELECT p.id,p.sequence,p."capturedAt",p."receivedAt",p."speedMps",p."accuracyM",p.source,
      ST_AsGeoJSON(p.point)::json point FROM "Position" p JOIN "Assignment" a ON a.id=p."assignmentId"
      WHERE a."missionId"=$1 AND ($2::uuid IS NULL OR a.id=$2)
      AND p."capturedAt" BETWEEN coalesce($3::timestamptz,'-infinity') AND coalesce($4::timestamptz,'infinity')
      AND ($5::timestamptz IS NULL OR (p."capturedAt",p.id)>($5,$6::uuid))
      ORDER BY p."capturedAt",p.id LIMIT $7`,[id(req),c.dispatcher?null:c.crew.id,query.from,query.to,cursor?.[0],cursor?.[1],query.limit+1])).rows;
    await tx.query(`INSERT INTO "AuditEntry"(id,"actorId",action,"subjectType","subjectId")
      VALUES(gen_random_uuid(),$1,'TRACKING_HISTORY','Mission',$2)`,[user.sub,id(req)]);
    const items=rows.slice(0,query.limit),last=items.at(-1);
    return {items,nextCursor:rows.length>items.length?last.capturedAt.toISOString()+"|"+last.id:null};
  })));
  router.get("/tracking/vehicles/:id",auth,handle(async(req,user)=>{
    const c=await access(pool,uuid.parse(req.query.missionId),user);
    const r=c.row;
    if(!c.staff||r.vehicleId!==id(req))throw unavailable();
    const route=await estimate(pool,c);
    return {vehicle:{id:r.vehicleId,code:r.code,kind:r.kind,state:r.vehicleState},
      mission:{id:r.id,incidentId:r.incidentId,state:r.state,version:r.version,destinationId:r.destinationId},
      snapshot:snapshot(c),currentLeg:c.leg,distanceM:route.distanceM,speedMps:r.speedMps,etaAt:route.estimatedArrivalAt};
  }));
  router.get("/tracking/vehicles",auth,handle(async(req,user)=>{
    const q=z.strictObject({limit,cursor:uuid.optional(),stationId:uuid.optional(),state:z.string().max(32).optional(),
      q:z.string().max(60).optional(),freshness:z.enum(["UNKNOWN","LIVE","STALE","OFFLINE"]).optional()}).parse(req.query);
    if(!(await pool.query(`SELECT FROM "RoleGrant" WHERE "userId"=$1 AND role='DISPATCHER' AND "endedAt" IS NULL AND "grantedAt"<=now()`,[user.sub])).rowCount)throw denied();
    const rows=(await pool.query(`SELECT m.id "missionId",v.id "vehicleId",v.code,v.kind,v.state,m.state "missionState",
      m.version "missionVersion",v."trackingVersion" version,p."capturedAt",p.sequence,p."speedMps",ST_AsGeoJSON(p.point)::json point
      FROM "Mission" m JOIN "Vehicle" v ON v.id=m."vehicleId" JOIN "Incident" i ON i.id=m."incidentId"
      LEFT JOIN "Position" p ON p.id=v."currentPositionId" AND EXISTS(SELECT FROM "Assignment" a WHERE a.id=p."assignmentId" AND a."missionId"=m.id AND a."endedAt" IS NULL)
      WHERE m.id IN (${scope}) AND ($2::uuid IS NULL OR i."stationId"=$2) AND ($3::text IS NULL OR v.state::text=$3)
      AND strpos(lower(v.code||' '||m.id::text),lower($4))>0 ORDER BY m.id`,[user.sub,q.stationId,q.state,q.q??""])).rows;
    const now=Date.now(),counts={UNKNOWN:0,LIVE:0,STALE:0,OFFLINE:0};
    const selected=rows.map(r=>{
      const ageSeconds=r.capturedAt?Math.max(0,(now-r.capturedAt.getTime())/1000):null;
      const state=freshness(ageSeconds);counts[state]++;
      return {...r,ageSeconds,freshness:state};
    }).filter(r=>(!q.freshness||q.freshness===r.freshness)&&(!q.cursor||r.missionId>q.cursor));
    const items=selected.slice(0,q.limit);
    return {items,counts,nextCursor:selected.length>items.length?items.at(-1).missionId:null,serverTime:new Date(now)};
  }));
  if(enabled()){
    const path="/dev/tracking/simulations";
    router.get(path,auth,handle((_,u)=>sim.list(u)));
    router.post(path,auth,handle((req,u)=>sim.start(u,req.body)));
    router.post(path+"/:id/actions",auth,handle((req,u)=>sim.action(u,id(req),req.body)));
    router.post(path+"/:id/close",auth,handle((req,u)=>sim.close(u,id(req))));
  }
  return {attach:live.attach,stop(){clearInterval(maintenance);sim.shutdown();live.stop()}};
}
