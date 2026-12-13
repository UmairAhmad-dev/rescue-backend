import { randomUUID } from "node:crypto";
import type { RequestHandler,Router } from "express";
import type { Pool,PoolClient } from "pg";
import { z } from "zod";
import { ApiError } from "../../platform/http/errors.js";
import { hospitalMember } from "./hospital.repository.js";
import { open, seal } from "./clinical.js";
import { simulate,simulationEnabled } from "./simulation.js";

const missing=()=>new ApiError(404,"NOT_FOUND","Record not available.");
const denied=()=>new ApiError(403,"FORBIDDEN","Access denied.");
const conflict=()=>new ApiError(409,"STATE","This action is no longer available. Refresh the record.");
type Context={tx:PoolClient;h:string;id:string;actor:string;user:string;body:unknown};
type Result={data:object;events?:string[];targets?:string[]};
type Action=(ctx:Context)=>Promise<Result>;

async function records(tx:PoolClient,h:string,id?:string,includeCompleted=false){
  return (await tx.query(`SELECT t.id,t."caseType",t."etaAt",t.state,t."arrivedAt",t."sentAt",t."acknowledgedAt",
    t."completedAt",t."elapsedMs",u.name AS "confirmedBy",i.id AS "incidentId",i.severity,
    m.state AS "missionStatus",v.code AS ambulance,i.type='SIMULATED' AS simulated,
    (t."etaAt"<now() AND t."arrivedAt" IS NULL) AS overdue,
    a.name AS "acknowledgedBy"
    FROM "Handover" t JOIN "Mission" m ON m.id=t."missionId" JOIN "Incident" i ON i.id=m."incidentId"
    JOIN "Vehicle" v ON v.id=m."vehicleId"
    LEFT JOIN "RoleGrant" g ON g.id=t."confirmedById" LEFT JOIN "User" u ON u.id=g."userId"
    LEFT JOIN LATERAL (SELECT staff.name FROM "Notification" n JOIN "Acknowledgment" ack ON ack."notificationId"=n.id
      JOIN "RoleGrant" r ON r.id=ack."staffId" JOIN "User" staff ON staff.id=r."userId"
      WHERE n."handoverId"=t.id AND n."hospitalId"=$1 ORDER BY ack.at LIMIT 1) a ON true
    WHERE t."hospitalId"=$1 AND m."destinationId"=$1 AND t.state<>'DRAFT'
    AND ($2::uuid IS NULL OR t.id=$2) AND ($3 OR t.state<>'COMPLETED')
    ORDER BY t."completedAt" DESC NULLS FIRST,t."etaAt"`,[h,id,includeCompleted])).rows;
}

export async function inbox(tx:PoolClient,h:string){
  const handovers=await records(tx,h);
  const alerts=(await tx.query(`SELECT n.id,n.kind,n."createdAt",n."handoverId",n.message,
    t."caseType",i.severity,i.id AS "incidentId",log.history,
    (json_array_length(log.history)>0) AS acknowledged
    FROM "Notification" n LEFT JOIN "Handover" t ON t.id=n."handoverId" AND t."hospitalId"=$1
    LEFT JOIN "Mission" m ON m.id=t."missionId"
    LEFT JOIN "Incident" i ON i.id=coalesce(m."incidentId",n."incidentId")
    CROSS JOIN LATERAL (SELECT coalesce(json_agg(json_build_object('name',u.name,'userId',u.id,'at',a.at) ORDER BY a.at),'[]') history
      FROM "Acknowledgment" a JOIN "RoleGrant" g ON g.id=a."staffId" JOIN "User" u ON u.id=g."userId"
      WHERE a."notificationId"=n.id) log
    WHERE n."hospitalId"=$1 AND (t.id IS NULL OR m."destinationId"=$1)
      AND (n.kind<>'CAPACITY_REMINDER' OR n.id=(SELECT r.id FROM "Notification" r
       WHERE r."hospitalId"=$1 AND r.kind='CAPACITY_REMINDER' AND r."createdAt">
        (SELECT max("recordedAt") FROM "CapacityUpdate" WHERE "hospitalId"=$1)
       ORDER BY r."createdAt" DESC LIMIT 1)) ORDER BY n."createdAt" DESC`,[h])).rows;
  const pending=alerts.filter(a=>!a.acknowledged && a.kind!=="CAPACITY_REMINDER");
  return {handovers,alerts,incomingCount:handovers.length,unacknowledgedCount:pending.length,
    criticalCount:pending.filter(a=>a.severity==="P1").length,simulation:simulationEnabled()};
}

const details:Action=async({tx,h,id,actor})=>{
  const [item]=await records(tx,h,id,true);
  if(!item)throw missing();
  const {rows:[data]}=await tx.query(`SELECT t.vitals,t."firstAid",p.id AS profile,
    CASE WHEN c.granted AND t.state<>'COMPLETED' AND i."closedAt" IS NULL THEN p.payload END AS history
    FROM "Handover" t JOIN "Mission" m ON m.id=t."missionId" JOIN "Incident" i ON i.id=m."incidentId"
    LEFT JOIN "MedicalProfile" p ON p."citizenId"=i."requesterId"
    LEFT JOIN LATERAL (SELECT granted FROM "Consent" WHERE "profileId"=p.id AND "incidentId"=i.id AND
      audience=(SELECT role FROM "RoleGrant" WHERE id=$3) ORDER BY revision DESC LIMIT 1) c ON true
    WHERE t.id=$1 AND t."hospitalId"=$2 AND m."destinationId"=$2`,[id,h,actor]);
  if(!data)throw missing();
  return {data:{...item,vitals:open(data.vitals,id+":vitals"),firstAid:open(data.firstAid,id+":firstAid"),
    history:data.history?open(data.history,data.profile+":history"):null}};
};

const acknowledge:Action=async({tx,h,id,actor})=>{
  // Notices are immutable. Serialize acknowledgments without requiring UPDATE on Notification.
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text,0))",[id]);
  const {rows:[notice]}=await tx.query(`SELECT n.id,n."handoverId" FROM "Notification" n
    WHERE n."hospitalId"=$1 AND ((n."handoverId"=$2 AND n.kind='PRE_ARRIVAL') OR
    (n.id=$2 AND n.kind='MAJOR_INCIDENT')) ORDER BY n."createdAt" LIMIT 1`,[h,id]);
  if(!notice)throw missing();
  const result=await tx.query(`INSERT INTO "Acknowledgment"(id,"notificationId","staffId")
    VALUES($1,$2,$3) ON CONFLICT ("notificationId","staffId") DO NOTHING RETURNING at`,[randomUUID(),notice.id,actor]);
  const at=result.rows[0]?.at ?? (await tx.query('SELECT at FROM "Acknowledgment" WHERE "notificationId"=$1 AND "staffId"=$2',[notice.id,actor])).rows[0].at;
  if(notice.handoverId){
    const {rows:[t]}=await tx.query(`SELECT t.state FROM "Handover" t JOIN "Mission" m ON m.id=t."missionId"
      WHERE t.id=$1 AND t."hospitalId"=$2 AND m."destinationId"=$2 FOR UPDATE OF t`,[id,h]);
    if(!t || t.state==="DRAFT" || (t.state==="COMPLETED" && result.rowCount))throw conflict();
    if(t.state==="SENT")await tx.query(`UPDATE "Handover" SET state='ACKNOWLEDGED',"acknowledgedAt"=$2 WHERE id=$1`,[id,at]);
  }
  return {data:{acknowledgedAt:at,duplicate:!result.rowCount},events:result.rowCount?
    [notice.handoverId?"handover.acknowledged":"alert.acknowledged"]:[]};
};

function transfer(arrival:boolean):Action{
  return async({tx,h,id,actor,user})=>{
    const {rows:[t]}=await tx.query(`SELECT t.*,m."vehicleId",m."incidentId",m.state mission,i.state incident,i.type
      FROM "Handover" t JOIN "Mission" m ON m.id=t."missionId" JOIN "Incident" i ON i.id=m."incidentId"
      WHERE t.id=$1 AND t."hospitalId"=$2 AND m."destinationId"=$2 AND m."endedAt" IS NULL FOR UPDATE`,[id,h]);
    if(!t)throw conflict();
    if(arrival){
      if(t.type!=="SIMULATED" || t.arrivedAt || t.mission!=="PATIENT_LOADED" || t.incident!=="MOVING_TO_HOSPITAL")throw conflict();
      await tx.query('UPDATE "Handover" SET "arrivedAt"=now() WHERE id=$1',[id]);
      await tx.query(`UPDATE "Mission" SET state='AT_HOSPITAL',version=version+1 WHERE id=$1`,[t.missionId]);
      await tx.query(`UPDATE "Incident" SET state='AT_HOSPITAL',version=version+1 WHERE id=$1`,[t.incidentId]);
    }else{
      if(!t.arrivedAt || t.state!=="ACKNOWLEDGED" || t.mission!=="AT_HOSPITAL" || t.incident!=="AT_HOSPITAL")throw conflict();
      if((await tx.query('SELECT FROM "Mission" WHERE "incidentId"=$1 AND id<>$2 AND "endedAt" IS NULL',[t.incidentId,t.missionId])).rowCount)
        throw new ApiError(409,"ACTIVE_BACKUP","Dispatch must resolve other active missions first.");
      await tx.query(`UPDATE "Handover" SET state='COMPLETED',"completedAt"=CURRENT_TIMESTAMP(3),"confirmedById"=$2,
        "elapsedMs"=extract(epoch FROM (CURRENT_TIMESTAMP(3)-"arrivedAt"))*1000 WHERE id=$1`,[id,actor]);
      await tx.query('UPDATE "Assignment" SET "endedAt"=now() WHERE "missionId"=$1 AND "endedAt" IS NULL',[t.missionId]);
      await tx.query(`UPDATE "Mission" SET state='COMPLETED',"endedAt"=now(),version=version+1 WHERE id=$1`,[t.missionId]);
      await tx.query(`UPDATE "Incident" SET state='CLOSED',"closedAt"=now(),version=version+1 WHERE id=$1`,[t.incidentId]);
      await tx.query(`UPDATE "Vehicle" SET state='AVAILABLE' WHERE id=$1 AND state='ON_MISSION'`,[t.vehicleId]);
    }
    for(const state of arrival?["AT_HOSPITAL"]:["HANDOVER_DONE","COMPLETED"])
      await tx.query('INSERT INTO "MissionEvent"(id,"missionId","actorId",state,"observedAt") VALUES($1,$2,$3,$4,now())',[randomUUID(),t.missionId,user,state]);
    return {data:(await records(tx,h,id,true))[0],events:[arrival?"handover.arrived":"handover.completed"]};
  };
}

// Narrow integration boundary for the assigned crew. Does not create a dispatch.
const send:Action=async({tx,id,user,body})=>{
  const input=z.strictObject({hospitalId:z.guid(),caseType:z.string().trim().min(1).max(120),
    vitals:z.union([z.string().min(1),z.record(z.string(),z.unknown())]),firstAid:z.string().min(1),etaAt:z.iso.datetime()}).parse(body);
  const h=input.hospitalId;
  const {rows:[assignment]}=await tx.query(`SELECT a.id,m."incidentId" FROM "Assignment" a
    JOIN "RoleGrant" g ON g.id=a."crewId" JOIN "Mission" m ON m.id=a."missionId"
    JOIN "Hospital" f ON f.id=m."destinationId"
    WHERE m.id=$1 AND m."destinationId"=$2 AND g."userId"=$3 AND g.role='CREW'
    AND a."endedAt" IS NULL AND g."endedAt" IS NULL AND g."grantedAt"<=now()
    AND m."endedAt" IS NULL AND m.state='PATIENT_LOADED' AND f.ownership='PUBLIC' FOR UPDATE`,[id,h,user]);
  if(!assignment)throw denied();
  const handoverId=randomUUID();
  await tx.query(`INSERT INTO "Handover"(id,"missionId","hospitalId","senderId","caseType",vitals,"firstAid","etaAt",state,"sentAt")
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'SENT',now())`,[handoverId,id,h,assignment.id,input.caseType,
    seal(typeof input.vitals==="string"?input.vitals:JSON.stringify(input.vitals),handoverId+":vitals"),seal(input.firstAid,handoverId+":firstAid"),input.etaAt]);
  await tx.query(`INSERT INTO "Notification"(id,kind,"hospitalId","handoverId","missionId","incidentId","createdById")
    VALUES($1,'PRE_ARRIVAL',$2,$3,$4,$5,$6)`,[randomUUID(),h,handoverId,id,assignment.incidentId,user]);
  return {data:{handoverId,state:"SENT"},events:["handover.sent","alert.created"],targets:[h]};
};

const major:Action=async({tx,body,user})=>{
  const input=z.strictObject({hospitalIds:z.array(z.guid()).min(1).max(100),message:z.string().trim().min(1).max(500),incidentId:z.guid().optional()}).parse(body);
  const grant=await tx.query(`SELECT g.id FROM "RoleGrant" g WHERE g."userId"=$1 AND g.role IN ('DISPATCHER','SUPERVISOR')
    AND g."endedAt" IS NULL AND g."grantedAt"<=now() AND ($2::uuid IS NULL OR EXISTS(
      SELECT FROM "Incident" WHERE id=$2 AND "stationId"=g."stationId")) FOR SHARE`,[user,input.incidentId]);
  if(!grant.rowCount)throw denied();
  const targets=[...new Set(input.hospitalIds)];
  const ids=[];
  for(const h of targets){
    const id=randomUUID();
    await tx.query(`INSERT INTO "Notification"(id,kind,"hospitalId","createdById",message,"incidentId")
      VALUES($1,'MAJOR_INCIDENT',$2,$3,$4,$5)`,[id,h,user,input.message,input.incidentId]);
    ids.push(id);
  }
  return {data:{notificationIds:ids,targetCount:ids.length},targets,events:["alert.major"]};
};

export function operations(router:Router,auth:RequestHandler,pool:Pool,deliver:(h:string,events:string[])=>Promise<void>){
  function route(scope:"hospital"|"handover"|"alert"|"integration"|"simulation", action:Action):RequestHandler{
    return async(req,res)=>{
      const {sub:user,sid}=res.locals.identity;
      const id=req.params.id?z.guid().parse(req.params.id):"";
      const tx=await pool.connect();
      try {
        await tx.query("BEGIN");
        let h=req.params.h?z.guid().parse(req.params.h):"";
        let actor="";
        if(scope!=="integration"){
          if(!h){
            const sql=scope==="alert"?'SELECT "hospitalId" FROM "Notification" WHERE id=$1 AND kind=\'MAJOR_INCIDENT\'':
              'SELECT "hospitalId" FROM "Handover" WHERE id=$1';
            h=(await tx.query(sql,[id])).rows[0]?.hospitalId;
            if(!h)throw missing();
          }
          actor=await hospitalMember(tx,sid,user,h,scope==="simulation")??"";
          if(!actor)throw denied();
          if(scope==="simulation" && (!simulationEnabled() || !(await tx.query(
            "SELECT FROM \"User\" WHERE id=$1 AND phone IN ('SIM-USER-1','SIM-USER-3')",[user])).rowCount))throw denied();
        }
        const result=await action({tx,h,id,actor,user,body:req.body});
        await tx.query(`INSERT INTO "AuditEntry"(id,"actorId",action,"subjectType","subjectId") VALUES($1,$2,$3,$4,$5)`,
          [randomUUID(),user,req.method+" "+req.route.path,scope,id||h||result.targets?.[0]]);
        await tx.query("COMMIT");
        if(result.events?.length)for(const target of result.targets??[h])void deliver(target,result.events);
        res.json({data:result.data});
      }catch(error){await tx.query("ROLLBACK");throw error;}
      finally{tx.release();}
    };
  }
  router.get("/hospitals/:h/handovers",auth,route("hospital",async({tx,h})=>({data:{items:await records(tx,h,undefined,true)}})));
  router.get("/handovers/:id",auth,route("handover",details));
  router.post("/handovers/:id/acknowledgments",auth,route("handover",acknowledge));
  router.post("/alerts/:id/acknowledgments",auth,route("alert",acknowledge));
  router.post("/handovers/:id/confirm",auth,route("handover",transfer(false)));
  router.post("/alerts/major",auth,route("integration",major));
  router.post("/missions/:id/handovers",auth,route("integration",send));
  if(simulationEnabled()){
    router.post("/dev/hospitals/:h/pre-arrival",auth,route("simulation",async({tx,h,user,body})=>{
      const data=await simulate(tx,h,user,body);
      return {data,events:data.handoverId?["handover.sent","alert.created"]:["alert.major"]};
    }));
    router.post("/dev/handovers/:id/arrival",auth,route("simulation",transfer(true)));
  }
}
