import { seal } from "./clinical.js";
import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../../platform/http/errors.js";

// Fixtures only. Never mount these operations for a production deployment.
export function simulationEnabled(){
  return process.env.NODE_ENV==="development" && process.env.HOSPITAL_SIMULATION==="true";
}

export async function simulate(tx:PoolClient,h:string,user:string,input:unknown){
  const {priority}=z.strictObject({priority:z.enum(["P1","P2","P3","MAJOR"])}).parse(input);
  const notificationId=randomUUID();
  if(priority==="MAJOR"){
    await tx.query(`INSERT INTO "Notification"(id,kind,"hospitalId","createdById",message)
      VALUES($1,'MAJOR_INCIDENT',$2,$3,'Simulation Â· major incident exercise')`,[notificationId,h,user]);
    return {notificationId};
  }
  const {rows:[template]}=await tx.query(`SELECT m."assignedById",a."crewId",i."stationId"
    FROM "Mission" m JOIN "Incident" i ON i.id=m."incidentId" JOIN "Assignment" a ON a."missionId"=m.id
    JOIN "Station" s ON s.id=i."stationId" WHERE i.type='SIMULATED' AND s.code='SIM-ST' AND m."destinationId"=$1 LIMIT 1`,[h]);
  if(!template)throw new ApiError(409,"NO_FIXTURE","Simulated crew fixtures required.");
  const incident=randomUUID(),vehicle=randomUUID(),mission=randomUUID(),assignment=randomUUID(),handoverId=randomUUID();
  await tx.query(`INSERT INTO "Incident"(id,"stationId","dispatcherId","callerPhone",type,point,"reportedAt",state,severity)
     SELECT $1,$2,$3,'SIM','SIMULATED',point,now(),'MOVING_TO_HOSPITAL',$4 FROM "Hospital" WHERE id=$5`,
     [incident,template.stationId,template.assignedById,priority,h]);
  await tx.query(`INSERT INTO "Vehicle"(id,code,"stationId",kind,state) VALUES($1,$2,$3,'AMBULANCE','ON_MISSION')`,
    [vehicle,'SIM-'+vehicle.slice(0,8),template.stationId]);
  await tx.query(`INSERT INTO "Mission"(id,"incidentId","vehicleId","assignedById","destinationId",state,"acceptedAt")
    VALUES($1,$2,$3,$4,$5,'PATIENT_LOADED',now())`,[mission,incident,vehicle,template.assignedById,h]);
  await tx.query('INSERT INTO "Assignment"(id,"missionId","crewId") VALUES($1,$2,$3)',[assignment,mission,template.crewId]);
  await tx.query(`INSERT INTO "Handover"(id,"missionId","hospitalId","senderId","caseType",vitals,"firstAid",state,"sentAt","etaAt")
    VALUES($1,$2,$3,$4,'Simulated transfer',$5,$6,'SENT',now(),now()+interval '8 minutes')`,
    [handoverId,mission,h,assignment,
      seal("Simulation · pulse 82 bpm, SpO₂ 97%",handoverId+":vitals"),
      seal("Simulation · no intervention recorded",handoverId+":firstAid")]);
  await tx.query(`INSERT INTO "Notification"(id,kind,"hospitalId","incidentId","missionId","handoverId","createdById")
    VALUES($1,'PRE_ARRIVAL',$2,$3,$4,$5,$6)`,[notificationId,h,incident,mission,handoverId,user]);
  return {notificationId,handoverId};
}
