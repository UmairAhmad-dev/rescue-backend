import {randomUUID} from "node:crypto";
import {z} from "zod";
import {access,conflict,denied,transaction,unavailable,valid,type Identity} from "./access.js";
import {roads} from "./roads.js";
import {follow,type Road} from "./routing.js";
import type {Tracking} from "./service.js";

type Run={
  id:string;owner:string;assignment:string;crew:Identity;operator:Identity;road:Road;
  speed:number;distance:number;sequence:number;version:number;last:number;
  state:"running"|"paused"|"stopped"|"closed";timer?:NodeJS.Timeout;writing?:Promise<void>;
};
const info=(r:Run)=>({runId:r.id,missionId:r.id,assignmentId:r.assignment,state:r.state,version:r.version});
export const enabled=()=>process.env.NODE_ENV==="development"&&process.env.TRACKING_SIMULATION==="true";
export class Simulator {
  private runs=new Map<string,Run>();
  constructor(private tracking:Tracking){}
  private async operator(user:Identity){
    if(!enabled()||!await valid(this.tracking.pool,user))throw denied();
    const row=(await this.tracking.pool.query(`SELECT g.id,s.id station FROM "RoleGrant" g JOIN "Station" s ON s.id=g."stationId"
      WHERE s.code='SIM-ST' AND g.role='DISPATCHER' AND g."userId"=$1 AND g."endedAt" IS NULL AND g."grantedAt"<=now()`,[user.sub])).rows[0];
    if(!row)throw denied();
    return row;
  }
  async list(user:Identity){
    await this.operator(user);
    return [...this.runs.values()].filter(r=>r.owner===user.sub).map(info);
  }
  async start(user:Identity,body:unknown){
    const dispatcher=await this.operator(user);
    const input=z.strictObject({fixtureId:z.enum(["A","B","C"]),scenario:z.literal("scene"),speedMps:z.number().min(1).max(25).default(8)}).parse(body);
    const index="ABC".indexOf(input.fixtureId),road=roads[index]!,end=road.line.at(-1)!;
    const id=randomUUID(),incident=randomUUID(),assignment=randomUUID(),vehicle=randomUUID();
    const crew=await transaction(this.tracking.pool,async tx=>{
      const member=(await tx.query(`SELECT g.id,g."userId" FROM "RoleGrant" g JOIN "User" u ON u.id=g."userId"
        WHERE g.role='CREW' AND g."stationId"=$1 AND g."endedAt" IS NULL AND g."grantedAt"<=now()
        AND u.phone=$2 AND u."disabledAt" IS NULL FOR UPDATE OF g`,[dispatcher.station,"SIM-USER-"+(6+index)])).rows[0];
      if(!member)throw unavailable();
      const type="TRACKING_DEMO_"+input.fixtureId;
      if((await tx.query('SELECT FROM "Incident" WHERE type=$1 AND "closedAt" IS NULL',[type])).rowCount)throw conflict();
      await tx.query(`INSERT INTO "Vehicle"(id,code,"stationId",kind,state)
        VALUES($1,$2,$3,'AMBULANCE','ON_MISSION')`,[vehicle,"TRK-"+input.fixtureId+"-"+id.slice(0,8),dispatcher.station]);
      await tx.query(`INSERT INTO "Incident"(id,"dispatcherId","stationId","callerPhone",type,point,address,"reportedAt",state)
        VALUES($1,$2,$3,$4,$5,ST_SetSRID(ST_MakePoint($6,$7),4326),'Sahiwal simulation',now(),'ON_THE_WAY')`,
        [incident,dispatcher.id,dispatcher.station,Buffer.from("TRK_SIM"),type,...end]);
      await tx.query(`INSERT INTO "Mission"(id,"incidentId","vehicleId","assignedById",state,"acceptedAt")
        VALUES($1,$2,$3,$4,'ON_THE_WAY',now())`,[id,incident,vehicle,dispatcher.id]);
      await tx.query(`INSERT INTO "Assignment"(id,"missionId","crewId","isTrackingSource") VALUES($1,$2,$3,true)`,[assignment,id,member.id]);
      // Internal fixture session only. No JWT issued and no operator-supplied crew ID.
      const sid=randomUUID();
      await tx.query(`INSERT INTO "Session"(id,"userId","expiresAt") VALUES($1,$2,now()+interval '30 minutes')`,[sid,member.userId]);
      return {sid,sub:member.userId};
    });
    const run:Run={id,owner:user.sub,assignment,operator:user,crew,road,speed:input.speedMps,
      distance:0,sequence:0,version:1,last:performance.now(),state:"running"};
    this.runs.set(id,run);
    this.tracking.simulations.add(id);
    await this.tick(run);
    if(run.state==="running")this.arm(run);
    return info(run);
  }
  private arm(run:Run){
    run.last=performance.now();
    run.timer=setInterval(()=>{
      if(!run.writing)run.writing=this.tick(run).finally(()=>{delete run.writing});
    },5000);
    run.timer.unref();
  }
  private async tick(run:Run){
    try{
      if(!(await access(this.tracking.pool,run.id,run.operator)).dispatcher)throw denied();
      const now=performance.now();
      if(run.sequence)run.distance+=run.speed*(now-run.last)/1000;
      run.last=now;
      const {point,finished}=follow(run.road,run.distance);
      await this.tracking.ingest(run.id,run.crew,{assignmentId:run.assignment,sequence:String(++run.sequence),
        point:{type:"Point",coordinates:point},speedMps:finished?0:run.speed,capturedAt:new Date().toISOString()},run.road);
      if(finished)this.stop(run);
    }catch{this.stop(run)}
  }
  private stop(run:Run){
    clearInterval(run.timer);
    this.tracking.simulations.delete(run.id);
    run.state="stopped";run.version++;
  }
  async action(user:Identity,id:string,body:unknown){
    await this.operator(user);
    const input=z.strictObject({action:z.enum(["pause","resume","stop","close"]),version:z.number().int()}).parse(body);
    const r=this.runs.get(id);
    if(!r||r.owner!==user.sub)throw unavailable();
    await r.writing;
    if(r.version!==input.version||r.state==="closed")throw conflict();
    if(!(await access(this.tracking.pool,id,user)).dispatcher)throw denied();
    if(input.action==="close")return this.close(user,id);
    if(input.action==="pause"&&r.state==="running"){
      clearInterval(r.timer);r.state="paused";r.version++;
    }else if(input.action==="resume"&&r.state==="paused"){
      r.operator=user;r.state="running";r.version++;this.arm(r);
    }else if(input.action==="stop"&&r.state!=="stopped")this.stop(r);
    else throw conflict();
    return info(r);
  }
  async close(user:Identity,id:string){
    await this.operator(user);
    await transaction(this.tracking.pool,async tx=>{
      const c=await access(tx,id,user,true);
      if(!c.dispatcher||!/^TRACKING_DEMO_[ABC]$/.test(c.row.type)||!c.row.code.startsWith("TRK-"))throw denied();
      await tx.query('UPDATE "Assignment" SET "endedAt"=now() WHERE "missionId"=$1 AND "endedAt" IS NULL',[id]);
      await tx.query(`UPDATE "Mission" SET state='COMPLETED',"endedAt"=now(),version=version+1 WHERE id=$1`,[id]);
      await tx.query(`UPDATE "Incident" SET state='CLOSED',"closedAt"=now(),version=version+1 WHERE id=$1`,[c.row.incidentId]);
      await tx.query(`UPDATE "Vehicle" SET state='OFF_DUTY' WHERE id=$1`,[c.row.vehicleId]);
      await tx.query(`INSERT INTO "AuditEntry"(id,"actorId",action,"subjectType","subjectId")
        VALUES(gen_random_uuid(),$1,'SIMULATION_CLOSED','Mission',$2)`,[user.sub,id]);
    });
    const r=this.runs.get(id);
    if(r){this.stop(r);r.state="closed";this.runs.delete(id)}
    this.tracking.changed();
    return {missionId:id,state:"closed"};
  }
  shutdown(){for(const r of this.runs.values())this.stop(r)}
}
