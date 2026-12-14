import {config} from 'dotenv'
import {createApp} from '../dist/app.js'
import {createPortal} from '../dist/modules/hospital/routes.js'
import request from 'supertest'
import assert from 'node:assert/strict'
config({quiet:true})
import pg from 'pg'
const uri=new URL(process.env.DATABASE_URL)
assert(/^riq_phase2a_[0-9a-f]{10}$/.test(process.env.RIQ_TEST_DB))
assert(['localhost','127.0.0.1'].includes(uri.hostname))
uri.pathname='/'+process.env.RIQ_TEST_DB
process.env.DATABASE_URL=uri.href
const db=new pg.Client({connectionString:uri.href})
await db.connect()
assert((await db.query("SELECT FROM pg_database WHERE datname=current_database() AND datname=$1 AND inet_server_addr() IN ('127.0.0.1','::1')",[process.env.RIQ_TEST_DB])).rowCount)
const portal=createPortal(process.env.DATABASE_URL,process.env.JWT_SECRET)
const app=request(createApp([],portal.router))
const pass=process.env.RIQ_FIXTURES.split(',')
let step=''
async function call(method,path,status,token,body,v,key){
step=method+' '+path.replace(/[a-f0-9-]{36}/g,':id')
const req=app[method]('/api/v1/'+path)
if(token)req.set('Authorization','Bearer '+token)
if(key)req.set('Idempotency-Key',key)
if(v)req.set('If-Match',String(v))
if(body)req.send(body)
const r=await req
if(status&&r.status!==status){console.log(step,r.status,r.body.error?.code,'expected',status);throw Error()}
if(!status)return r.status
return r.body.data
}
const login=(n)=>call('post','sessions',201,null,{phone:'SIM-USER-'+n,password:pass[n-1]})
try{
await call('get','triage/queue',401)
const t=(await login(5)).accessToken
const h=(await login(1)).accessToken
await call('get','triage/queue',403,h)
const {ruleVersion}=await call('get','triage/questionnaire',200,t)
const {id}=await call('post','dev/triage/incidents',201,t,{scenario:0})
const path='incidents/'+id
const external=(await db.query('SELECT id FROM "Incident" WHERE "callerPhone"<>$1 LIMIT 1',[Buffer.from('TRIAGE_SIM_V1')])).rows[0]
await call('get','incidents/'+external.id+'/triage',404,t)
await call('get',path+'/triage',403,h)
const post=(body,v,key,expected)=>call('post',path+'/assessments',expected,t,body,v,id+key)
const input={ruleVersion,checkRevision:1,answers:{conscious:'yes',breathing:'normal',bleeding:'no',accidentType:'broken bone'}}
await post({...input,answers:{conscious:'maybe'}},1,'bad',422)
const a=await post(input,1,'one',201)
assert.equal(a.suggestedSeverity,'P2')
assert.equal((await post(input,1,'one',201)).assessmentId,a.assessmentId)
await post({...input,answers:{}},1,'one',409)
const decide=(v,finalSeverity,status,reasonCode)=>call('post',path+'/triage-decisions',status,t,{assessmentId:a.assessmentId,finalSeverity,reasonCode},v,id+v)
await decide(2,'P2',201)
await decide(3,'P1',422)
await decide(3,'P1',422,'   ')
const d=await decide(3,'P1',201,'Simulation review')
assert.equal(d.previous,'P2')
const read=await call('get',path+'/triage',200,t)
assert.deepEqual(read.assessment.answers,input.answers)
assert.equal(read.assessment.modelSeverity,a.modelSeverity)
assert.equal(read.assessment.modelVersion,a.modelVersion)
if(process.env.EXPECT_ML==='online'){
  assert.ok(a.modelVersion && ['P1','P2','P3'].includes(a.modelSeverity))
  assert.equal(a.comparison,a.modelSeverity===a.suggestedSeverity?'agree':'disagree')
}
if(process.env.EXPECT_ML==='offline')assert.equal(a.modelSeverity,null)
assert.equal(read.assessment.services.length,2)
assert.equal(read.incident.severity,'P1')
const results=await Promise.all(['x','y'].map(k=>post({...input,checkRevision:2,answers:{}},4,k)))
assert.deepEqual(results.sort(),[201,412])
await decide(5,'P3',409,'Stale revision')
const {history}=await call('get',path+'/triage/history',200,t)
assert.equal(history[0].status,'INCOMPLETE')
assert.equal(history[1].decisions.length,2)
assert.equal((await db.query('SELECT FROM "AuditEntry" WHERE "subjectId"=$1 AND action=\'TRIAGE_OVERRIDE\' AND reason=$2',[d.decisionId,'Simulation review'])).rowCount,1)
await assert.rejects(db.query('UPDATE "TriageDecision" SET revision=revision WHERE id=$1',[d.decisionId]))
console.log('Integration passed')
}catch(e){console.log('failed at',step,e.code,e.stack?.split('\n').find(l=>l.includes('triage.integration'))?.slice(-12));process.exitCode=1}
finally{await portal.close();await db.end()}
