import { advisory, available, compare } from "./advisory.js";
import type { Router,RequestHandler,Request } from "express";
import type { Pool,PoolClient } from "pg";
import { createCipheriv,createDecipheriv,createHmac,randomBytes,randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../../platform/http/errors.js";
import { evaluate, notice, questions, rules, submission, version } from "./engine.js";

const marker=Buffer.from("TRIAGE_SIM_V1");
const scenarios=[
  ["Road accident","High Street, Sahiwal",73.106,30.67],
  ["Injury","Farid Town, Sahiwal",73.101,30.681],
  ["Medical call","Jinnah Chowk, Sahiwal",73.11,30.663]
];
const decision=z.strictObject({assessmentId:z.guid(),finalSeverity:z.enum(["P1","P2","P3"]),reasonCode:z.string().trim().min(1).max(200).optional()});
const conflict=()=>new ApiError(409,"REVISION_CONFLICT","Refresh the incident before submitting again.");
const scope=`i."stationId"=$1 AND i."callerPhone"=$2 AND ($3::boolean OR i."dispatcherId"=$4)`;
const summary=`i.id,i.type,i.address,i."reportedAt",i.version,i.severity,
  (SELECT status FROM "Assessment" WHERE "incidentId"=i.id ORDER BY revision DESC LIMIT 1) status`;

function seal(key:Buffer,label:string,value:string){
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(Buffer.from(label));
  const data=Buffer.concat([cipher.update(value),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]);
}
function open(key:Buffer,label:string,value:Buffer){
  const cipher=createDecipheriv("aes-256-gcm",key,value.subarray(0,12));
  cipher.setAAD(Buffer.from(label));
  cipher.setAuthTag(value.subarray(12,28));
  return Buffer.concat([cipher.update(value.subarray(28)),cipher.final()]).toString();
}

async function materialize(tx:PoolClient){
  const inserted=await tx.query('INSERT INTO "RuleSet"(id,version) VALUES(gen_random_uuid(),$1) ON CONFLICT DO NOTHING RETURNING id',[version]);
  if(!inserted.rowCount)return (await tx.query('SELECT id FROM "RuleSet" WHERE version=$1',[version])).rows[0].id;
  const set=inserted.rows[0].id;
  for(const [i,q] of questions.entries())await tx.query(`INSERT INTO "Question"(id,"setId",code,prompt,"answerSchema",ordinal)
    VALUES(gen_random_uuid(),$1,$2,$3,$4,$5)`,[set,q.code,q.prompt,q,i+1]);
  for(const [i,r] of rules.entries())await tx.query(`INSERT INTO "TriageRule"(id,"setId",code,precedence,predicate,severity,services,reason)
    VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7)`,[set,r.code,i+1,{any:r.any,fallback:r.code==="R12"},r.severity,r.services,r.reason]);
  return set;
}

async function history(tx:PoolClient,id:string,key:Buffer,latest:boolean){
  const rows=(await tx.query(`SELECT a.id "assessmentId",a.status,a.revision,a."submittedAt",u.name author,
    s.version "ruleVersion",r.severity "suggestedSeverity",to_json(r.services) services,r.reason,r."matchedCodes",r."modelSeverity",r."modelVersion",
    (SELECT json_object_agg(m.code,m.reason) FROM "TriageRule" m WHERE m."setId"=a."setId" AND m.code=ANY(r."matchedCodes")) explanations,t.code "ruleCode",
    (SELECT json_agg(json_build_object('id',d.id,'previous',d.previous,'finalSeverity',d.final,'reasonCode',d."reasonCode",
       'actor',person.name,'decidedAt',d."decidedAt") ORDER BY d.revision DESC)
     FROM "TriageDecision" d JOIN "RoleGrant" g ON d."actorId"=g.id JOIN "User" person ON person.id=g."userId"
     WHERE d."assessmentId"=a.id) decisions
    FROM "Assessment" a JOIN "RoleGrant" author ON author.id=a."authorId" JOIN "User" u ON u.id=author."userId"
    JOIN "RuleSet" s ON s.id=a."setId" LEFT JOIN "TriageRecommendation" r ON r."assessmentId"=a.id
    LEFT JOIN "TriageRule" t ON t.id=r."ruleId" WHERE a."incidentId"=$1 ORDER BY a.revision DESC LIMIT $2`,[id,latest?1:null])).rows;
  if(rows.length){
    const answers=await tx.query(`SELECT a."assessmentId",q.code,a.value FROM "Answer" a JOIN "Question" q ON q.id=a."questionId"
      WHERE a."assessmentId"=ANY($1::uuid[])`,[rows.map(r=>r.assessmentId)]);
    for(const r of rows){
      r.answers=Object.fromEntries(answers.rows.filter(a=>a.assessmentId===r.assessmentId).map(a=>[a.code,open(key,r.assessmentId+":"+a.code,a.value)]));
      r.decisions??=[];
      r.notice=notice;
      r.comparison=compare(r.suggestedSeverity,r.modelSeverity);
    }
  }
  return rows;
}

type Context={tx:PoolClient;user:string;actor:string;incident:{id:string;version:number;severity:string|null};req:Request;key:Buffer};
async function submit({tx,actor,user,incident,req,key}:Context){
  const {answers,checkRevision}=submission.parse(req.body);
  const last=(await tx.query('SELECT max(revision) n FROM "Assessment" WHERE "incidentId"=$1',[incident.id])).rows[0].n;
  if(checkRevision!==Number(last)+1)throw conflict();
  const set=await materialize(tx);
  const id=randomUUID();
  let result;
  try{result=evaluate(answers)}catch{result=null}
  const ml=result?await advisory(answers):null;
  const status=result?.status??"FAILED";
  await tx.query(`INSERT INTO "Assessment"(id,"incidentId","setId",revision,"authorId",status) VALUES($1,$2,$3,$4,$5,$6)`,
    [id,incident.id,set,checkRevision,actor,status]);
  for(const [code,value] of Object.entries(answers))await tx.query(`INSERT INTO "Answer"(id,"assessmentId","questionId",value)
    SELECT gen_random_uuid(),$1,id,$2 FROM "Question" WHERE "setId"=$3 AND code=$4`,[id,seal(key,id+":"+code,value),set,code]);
  if(result)await tx.query(`INSERT INTO "TriageRecommendation"(id,"assessmentId","ruleId",severity,services,reason,"matchedCodes","modelSeverity","modelVersion")
    SELECT gen_random_uuid(),$1,id,severity,services,reason,$2,$5,$6 FROM "TriageRule" WHERE "setId"=$3 AND code=$4`,
    [id,result.matchedCodes,set,result.ruleCode,ml?.modelSeverity,ml?.modelVersion]);
  await tx.query(`INSERT INTO "AuditEntry"(id,"actorId",action,"subjectType","subjectId") VALUES(gen_random_uuid(),$1,'TRIAGE_'||$2::text,'Assessment',$3)`,[user,status,id]);
  await tx.query('UPDATE "Incident" SET version=version+1 WHERE id=$1',[incident.id]);
  return {assessmentId:id,status,...result,...ml,comparison:compare(result?.suggestedSeverity??"",ml?.modelSeverity??null),version:incident.version+1};
}

async function decide({tx,user,actor,incident,req}:Context){
  const {assessmentId,finalSeverity,reasonCode}=decision.parse(req.body);
  const row=(await tx.query(`SELECT a.id,r.severity,(SELECT count(*)::int FROM "TriageDecision" WHERE "assessmentId"=a.id) n
    FROM "Assessment" a LEFT JOIN "TriageRecommendation" r ON r."assessmentId"=a.id
    WHERE a."incidentId"=$1 ORDER BY a.revision DESC LIMIT 1`,[incident.id])).rows[0];
  if(!row?.severity||row.id!==assessmentId)throw conflict();
  const previous=incident.severity??row.severity;
  const changed=finalSeverity!==row.severity||previous!==finalSeverity;
  if(changed&&!reasonCode)throw new ApiError(422,"REASON_REQUIRED","Enter a reason for the priority change.");
  if(row.n&&previous===finalSeverity)throw conflict();
  const id=randomUUID(),audit=randomUUID();
  await tx.query(`INSERT INTO "AuditEntry"(id,"actorId",action,"subjectType","subjectId",before,after,reason)
    VALUES($1,$2,$3,'TriageDecision',$4,$5,$6,$7)`,[audit,user,changed?"TRIAGE_OVERRIDE":"TRIAGE_CONFIRM",id,Buffer.from(previous),Buffer.from(finalSeverity),reasonCode]);
  const saved=await tx.query(`INSERT INTO "TriageDecision"(id,"assessmentId","actorId",previous,final,"reasonCode",revision,"auditId")
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING "decidedAt"`,[id,assessmentId,actor,previous,finalSeverity,reasonCode,row.n+1,audit]);
  await tx.query(`UPDATE "Incident" SET severity=$1,version=version+1,state='TRIAGED' WHERE id=$2`,[finalSeverity,incident.id]);
  return {decisionId:id,previous,finalSeverity,decidedAt:saved.rows[0].decidedAt,version:incident.version+1};
}

export function triageRoutes(router:Router,auth:RequestHandler,pool:Pool){
  if(process.env.NODE_ENV!=="development"||process.env.TRIAGE_SIMULATION!=="true")return;
  if(!/^[a-f0-9]{64}$/i.test(process.env.TRIAGE_KEY??""))throw Error("Configure a 32-byte hex TRIAGE_KEY for simulation");
  const key=Buffer.from(process.env.TRIAGE_KEY!,"hex");
  function scoped(mode:"questions"|"queue"|"create"|"latest"|"history"|"submit"|"decide"):RequestHandler{
    return async(req,res)=>{
      const {sub:user,sid}=res.locals.identity;
      const tx=await pool.connect();
      try{
        await tx.query("BEGIN");
        const grant=(await tx.query(`SELECT g.id,g.role,g."stationId" FROM "RoleGrant" g
          JOIN "Station" st ON st.id=g."stationId" JOIN "Session" s ON s."userId"=g."userId"
          WHERE s.id=$1 AND s."userId"=$2 AND s."revokedAt" IS NULL AND s."expiresAt">now()
          AND g.role IN ('DISPATCHER','SUPERVISOR') AND g."endedAt" IS NULL AND g."grantedAt"<=now()
          AND st.code='SIM-ST' ORDER BY g.role DESC LIMIT 1 FOR SHARE OF g,s`,[sid,user])).rows[0];
        if(!grant)throw new ApiError(403,"FORBIDDEN","Simulation dispatch access required.");
        const actor=grant.id;
        const params=[grant.stationId,marker,grant.role==="SUPERVISOR",actor];
        let data;
        if(mode==="questions")data={questions,ruleVersion:version,notice,mlAvailable:await available()};
        else if(mode==="queue")data=(await tx.query(`SELECT ${summary} FROM "Incident" i WHERE ${scope} ORDER BY i."reportedAt" DESC`,params)).rows;
        else if(mode==="create"){
          const {scenario}=z.strictObject({scenario:z.number().int().min(0).max(scenarios.length-1)}).parse(req.body);
          const [type,address,x,y]=scenarios[scenario]!;
          data=(await tx.query(`INSERT INTO "Incident"(id,"dispatcherId","stationId","callerPhone",type,address,point,"reportedAt")
            VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,ST_SetSRID(ST_MakePoint($6,$7),4326),now()) RETURNING id,version`,
            [actor,grant.stationId,marker,type,address,x,y])).rows[0];
        }else{
          const id=z.guid().parse(req.params.id);
          const incident=(await tx.query(`SELECT ${summary} FROM "Incident" i WHERE ${scope} AND i.id=$5 FOR UPDATE OF i`,[...params,id])).rows[0];
          if(!incident)throw new ApiError(404,"NOT_FOUND","Incident unavailable.");
          if(mode==="latest"||mode==="history"){
            const rows=await history(tx,id,key,mode==="latest");
            data={incident,version:incident.version,...(mode==="latest"?{assessment:rows[0]??null,decision:rows[0]?.decisions[0]??null}:{history:rows})};
          }else{
            const operation="triage."+mode;
            const token=z.string().trim().min(1).max(100).parse(req.get("Idempotency-Key"));
            const hash=createHmac("sha256",key).update(JSON.stringify([id,req.body])).digest("hex");
            const prior=(await tx.query('SELECT * FROM "RequestReceipt" WHERE "actorId"=$1 AND operation=$2 AND key=$3',[user,operation,token])).rows[0];
            if(prior){
              if(prior.bodyHash!==hash)throw conflict();
              const rows=await history(tx,id,key,false);
              const a=rows.find(a=>a.assessmentId===prior.resultId);
              const d=rows.flatMap(a=>a.decisions).find(d=>d.id===prior.resultId);
              data={...(a??d),...(d?{decisionId:d.id}:{}),version:incident.version,replayed:true};
            }else{
              if(req.get("If-Match")!==String(incident.version))throw new ApiError(412,"STALE","Refresh to review the latest revision.");
              const context={tx,actor,user,incident,req,key};
              data=mode==="submit"?await submit(context):await decide(context);
              await tx.query(`INSERT INTO "RequestReceipt"(id,"actorId",operation,key,"bodyHash","resultId")
                VALUES(gen_random_uuid(),$1,$2,$3,$4,$5)`,[user,operation,token,hash,"assessmentId" in data?data.assessmentId:data.decisionId]);
            }
          }
        }
        await tx.query("COMMIT");
        res.status(req.method==="POST"?201:200).json({data});
      }catch(e){await tx.query("ROLLBACK");throw e}finally{tx.release()}
    };
  }
  router.get("/triage/questionnaire",auth,scoped("questions"));
  router.get("/triage/queue",auth,scoped("queue"));
  router.post("/dev/triage/incidents",auth,scoped("create"));
  router.post("/incidents/:id/assessments",auth,scoped("submit"));
  router.get("/incidents/:id/triage",auth,scoped("latest"));
  router.get("/incidents/:id/triage/history",auth,scoped("history"));
  router.post("/incidents/:id/triage-decisions",auth,scoped("decide"));
}
