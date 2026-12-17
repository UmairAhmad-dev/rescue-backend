import { trackingRoutes } from "../tracking/routes.js";
import { triageRoutes } from "../triage/routes.js";
import { hospitalHub } from "./live.js";
import { inbox,operations } from "./operations.js";
import { Router, type RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import bcrypt from "bcrypt";
import { z } from "zod";
import { PrismaClient } from "../../generated/prisma/client.js";
import { createDatabaseAdapter } from "../../platform/db/adapter.js";
import { sessions } from "../../platform/auth/sessions.js";
import { ApiError } from "../../platform/http/errors.js";
import { hospitalMember, insertHospital } from "./hospital.repository.js";
import { departmentInput, hospitalRegistration } from "./hospital.validation.js";
import { current, departments, history, saveCapacity } from "./capacity.js";

const forbidden = () => new ApiError(403,"FORBIDDEN","This operation is not available to your account.");
const missing = () => new ApiError(404,"NOT_FOUND","Record not found.");
const role = z.enum(["HOSPITAL_ADMIN","HOSPITAL_STAFF"]);
const staffInput = z.union([
  z.strictObject({ userId:z.guid(), role }),
  z.strictObject({ name:z.string().trim().min(1).max(100),phone:z.string().regex(/^03\d{9}$/),
    password:z.string().min(8).regex(/[a-zA-Z]/).regex(/\d/).refine(p=>Buffer.byteLength(p)<=72),role }),
]);
const profileInput=hospitalRegistration.pick({name:true,address:true,point:true}).partial()
  .refine(v=>Object.keys(v).length>0);
type Context = { tx:PoolClient; h:string; actor:string; user:string; body:unknown; id:string };
type Action = (ctx:Context)=>Promise<object>;

export function createPortal(url:string,secret:string) {
  const pool=new Pool({connectionString:url,connectionTimeoutMillis:5000});
  const prisma=new PrismaClient({adapter:createDatabaseAdapter(url)});
  const router=Router();
  router.use((_req,res,next)=>{res.set("Cache-Control","no-store"); next();});
  const hub=hospitalHub(pool,secret);
  const auth=sessions(router,prisma,secret,()=>void hub.deliver());
  const tracking=trackingRoutes(router,auth,pool,secret);
  triageRoutes(router,auth,pool);
  operations(router,auth,pool,hub.deliver);
  const base="/hospitals/:h";

  function scoped(admin:boolean,action:Action):RequestHandler {
    return async (req,res)=>{
      const {sub:user,sid}=res.locals.identity;
      const registration=req.method==="POST" && req.route.path==="/hospitals";
      const h=registration ? "" : z.guid().parse(req.params.h);
      const id=req.params.id ? z.guid().parse(req.params.id) : "";
      const write=req.method!=="GET" && req.method!=="HEAD";
      const tx=await pool.connect();
      try {
        await tx.query("BEGIN");
        let data: Record<string,unknown>;
        if(registration){
          const grant=await tx.query(`SELECT id FROM "RoleGrant" WHERE "userId"=$1 AND role='SYSTEM_ADMIN'
            AND "endedAt" IS NULL AND "grantedAt"<=now() FOR SHARE`,[user]);
          if(!grant.rowCount) throw forbidden();
          const created=await insertHospital(tx,hospitalRegistration.parse(req.body));
          data={hospitalId:created.id,version:created.version};
        } else {
          const actor=await hospitalMember(tx,sid,user,h,admin);
          if(!actor) throw forbidden();
          const lock=write?'SELECT version FROM "Hospital" WHERE id=$1 FOR UPDATE':'SELECT version FROM "Hospital" WHERE id=$1 FOR SHARE';
          const {rows:[hospital]}=await tx.query(lock,[h]);
          let version=Number(hospital.version);
          if(write){
            if(!req.get("If-Match"))throw new ApiError(428,"VERSION_REQUIRED","Supply the hospital version.");
            if(req.get("If-Match")?.replaceAll('"','')!==String(version))
              throw new ApiError(412,"STALE","Another user changed this hospital. Refresh before saving.");
          }
          data={...await action({tx,h,actor,user,body:req.body,id}),version:write?++version:version};
          if(write)await tx.query('UPDATE "Hospital" SET version=$1 WHERE id=$2',[version,h]);
        }
        if(write || req.route.path.endsWith("/inbox")) {
          await tx.query(`INSERT INTO "AuditEntry"(id,"actorId",action,"subjectType","subjectId")
            VALUES($1,$2,$3,'Hospital',$4)`,[randomUUID(),user,req.method+" "+req.route.path,h || (data as {hospitalId:string}).hospitalId]);
        }
        await tx.query("COMMIT");
        if(write && h){
          const event = req.route.path.includes('/staff') ? 'staff.updated' :
            req.route.path.endsWith('/advisory') ? 'advisory.updated' :
            req.route.path===base ? 'hospital.updated' : 'capacity.updated';
          void hub.deliver(h,[event]);
        }
        res.status(req.method==="POST"?201:200).json({data});
      } catch(error){await tx.query("ROLLBACK");throw error;}
      finally {tx.release();}
    };
  }
  router.post("/hospitals",auth,scoped(true,async()=>({})));
  router.get(base,auth,scoped(false,async({tx,h})=>(await tx.query(`SELECT id AS "hospitalId",name,code,address,ownership,
    json_build_object('type','Point','coordinates',array[ST_X(point),ST_Y(point)]) point FROM "Hospital" WHERE id=$1`,[h])).rows[0]));
  router.patch(base,auth,scoped(true,async({tx,h,body})=>{
    const p=profileInput.parse(body);
    await tx.query(`UPDATE "Hospital" SET name=coalesce($1,name), address=coalesce($2,address),
      point=CASE WHEN $3::float8 IS NULL THEN point ELSE ST_SetSRID(ST_MakePoint($3,$4),4326) END WHERE id=$5`,
      [p.name,p.address,p.point?.coordinates[0],p.point?.coordinates[1],h]);
    return {hospitalId:h};
  }));
  router.get(base+"/departments",auth,scoped(false,async({tx,h})=>({departments:await departments(tx,h)})));
  router.put(base+"/departments/:id",auth,scoped(true,async({tx,h,id,body})=>{
    const d=departmentInput.parse(body);
    const result=await tx.query(`INSERT INTO "Department"(id,"hospitalId",name,specialty,"totalBeds") VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(id) DO UPDATE SET name=$3,specialty=$4,"totalBeds"=$5 WHERE "Department"."hospitalId"=$2 AND "Department"."retiredAt" IS NULL`,
      [id,h,d.name,d.specialty,d.totalBeds]);
    if(!result.rowCount)throw missing();
    return {departmentId:id};
  }));
  router.get(base+"/capacity",auth,scoped(false,({tx,h})=>current(tx,h)));
  router.get(base+"/capacity/history",auth,scoped(false,async({tx,h})=>({items:await history(tx,h,30)})));
  router.put(base+"/capacity",auth,scoped(false,({tx,h,actor,body})=>saveCapacity(tx,h,actor,body)));
  router.put(base+"/advisory",auth,scoped(true,async({tx,h,actor,body})=>{
    const {busy,reason}=z.strictObject({busy:z.boolean(),reason:z.string().trim().max(300).optional()}).parse(body);
    if(busy&&!reason)throw new ApiError(422,"REASON","Enter a reason for the advisory.");
    await tx.query('UPDATE "Advisory" SET "clearedAt"=now() WHERE "hospitalId"=$1 AND "clearedAt" IS NULL',[h]);
    if(busy)await tx.query('INSERT INTO "Advisory"(id,"hospitalId","authorId",reason) VALUES($1,$2,$3,$4)',[randomUUID(),h,actor,reason]);
    return {busy};
  }));
  router.get(base+"/staff",auth,scoped(true,async({tx,h})=>({members:(await tx.query(`SELECT DISTINCT ON (u.id,g.role)
    g.id AS "membershipId",u.id AS "userId",u.name,u.phone,g.role,g."endedAt" IS NULL AND u."disabledAt" IS NULL AS active
    FROM "RoleGrant" g JOIN "User" u ON u.id=g."userId" WHERE g."hospitalId"=$1 ORDER BY u.id,g.role,g."endedAt" NULLS FIRST,g."grantedAt" DESC`,[h])).rows})));
  router.post(base+"/staff",auth,scoped(true,async({tx,h,body})=>{
    const input=staffInput.parse(body);
    const uid="userId" in input?input.userId:randomUUID();
    if("userId" in input){
      const prior=await tx.query(`SELECT FROM "RoleGrant" g JOIN "User" u ON u.id=g."userId"
        WHERE g."userId"=$1 AND g."hospitalId"=$2 AND u."disabledAt" IS NULL`,[uid,h]);
      if(!prior.rowCount) throw forbidden();
    }else{
      await tx.query('INSERT INTO "User"(id,name,phone,"passwordHash") VALUES($1,$2,$3,$4)',
        [uid,input.name,input.phone,await bcrypt.hash(input.password,12)]);
    }
    const membershipId=randomUUID();
    await tx.query('INSERT INTO "RoleGrant"(id,"hospitalId","userId",role) VALUES($1,$2,$3,$4)',[membershipId,h,uid,input.role]);
    return {membershipId,active:true};
  }));
  router.patch(base+"/staff/:id",auth,scoped(true,async({tx,h,id,user,body})=>{
    const {active}=z.strictObject({active:z.boolean()}).parse(body);
    const {rows:[g]}=await tx.query('SELECT * FROM "RoleGrant" WHERE id=$1 AND "hospitalId"=$2 FOR UPDATE',[id,h]);
    if(!g) throw missing();
    if(g.userId===user)throw forbidden();
    if(active&&g.endedAt){
      const membershipId=randomUUID();
      const created=await tx.query(`INSERT INTO "RoleGrant"(id,"hospitalId","userId",role)
        SELECT $1,$2,id,$3::"Role" FROM "User" WHERE id=$4 AND "disabledAt" IS NULL`,[membershipId,h,g.role,g.userId]);
      if(!created.rowCount)throw forbidden();
      return {active,membershipId};
    }
    if(!active&&!g.endedAt){
      await tx.query('UPDATE "RoleGrant" SET "endedAt"=now() WHERE id=$1',[id]);
      await tx.query('UPDATE "Session" SET "revokedAt"=now() WHERE "userId"=$1 AND "revokedAt" IS NULL',[g.userId]);
    }
    return {active,membershipId:id};
  }));
  router.get(base+"/inbox",auth,scoped(false,({tx,h})=>inbox(tx,h)));
  return {router,hub,tracking,close:async()=>{tracking.stop();hub.stop();await Promise.all([pool.end(),prisma.$disconnect()]);}};
}
