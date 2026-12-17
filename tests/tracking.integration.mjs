// Run after build with an isolated seeded database and protected fixture password.
import {config} from 'dotenv'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {createApp} from '../dist/app.js'
import {createPortal} from '../dist/modules/hospital/routes.js'
import {attachSocketServer} from '../dist/platform/realtime/socket.js'
import {io} from '../../rescue-web/apps/admin-dashboard/node_modules/socket.io-client/build/esm/index.js'
import pg from 'pg'
import bcrypt from 'bcrypt'
import {randomUUID} from 'node:crypto'
import request from 'supertest'
config({quiet:true})
const url=new URL(process.env.DATABASE_URL)
assert(['localhost','127.0.0.1'].includes(url.hostname)&&/^riq_phase2a_[a-f0-9]{10}$/.test(process.env.RIQ_TEST_DB))
url.pathname='/'+process.env.RIQ_TEST_DB
process.env.TRACKING_SIMULATION='true'
process.env.TRACKING_OSRM_URL='http://127.0.0.1:1'
const db=new pg.Client({connectionString:url.href})
await db.connect()
assert((await db.query("SELECT current_database()=$1 AND inet_server_addr() IN ('127.0.0.1','::1') ok",[process.env.RIQ_TEST_DB])).rows[0].ok)
const portal=createPortal(url.href,process.env.JWT_SECRET)
const server=createApp([],portal.router).listen(0,'127.0.0.1')
await once(server,'listening')
const hub=attachSocketServer(server,[])
portal.tracking.attach(hub)
const api=request(server)
let step='start'
const sockets=[]
async function call(token,path,body,status=200){
  step=path
  const req=api[body?'post':'get']('/api/v1/'+path)
  if(token)req.set('Authorization','Bearer '+token)
  if(body)req.send(body)
  const r=await req
  if(r.status!==status)throw Error('status '+r.status+' expected '+status+' '+r.body.error?.code)
  return r.body.data
}
const login=async n=>(await call(null,'sessions',{phone:'SIM-USER-'+n,password:process.env.RIQ_DEMO_PASSWORD},201)).accessToken
const sim='dev/tracking/simulations'
function socket(token){
  const s=io('http://127.0.0.1:'+server.address().port+'/tracking',{path:'/api/v1/socket.io',auth:{token},transports:['websocket'],reconnection:false})
  sockets.push(s)
  return s
}
async function until(test){
  for(let i=0;i<60;i++){if(await test())return;await wait(150)}
  throw Error('timeout')
}
const created=[]
try{
  const d=await login(5),crew=await login(6),other=await login(7),hospital=await login(1)
  await call(null,'tracking/vehicles',null,401)
  await call(crew,'tracking/vehicles',null,403)
  await call(other,sim,{scenario:'scene',fixtureId:'A'},403)
  const incoming=(await db.query(`SELECT m.id FROM "Handover" t JOIN "Mission" m ON m.id=t."missionId"
    JOIN "Hospital" h ON h.id=t."hospitalId" WHERE h.code='SIM-H1' AND m.state='PATIENT_LOADED'
    AND t.state IN ('SENT','ACKNOWLEDGED') AND t."arrivedAt" IS NULL LIMIT 1`)).rows[0]
  assert.ok(incoming)
  const hospitalPath='missions/'+incoming.id+'/'
  const restricted=await call(hospital,hospitalPath+'tracking')
  assert.equal(restricted.speedMps,undefined)
  await call(hospital,hospitalPath+'positions',null,403)
  await call(await login(3),hospitalPath+'tracking',null,404)
  const uid=randomUUID(),cid=randomUUID(),password=randomUUID(),phoneId='TRK-'+uid
  await db.query(`INSERT INTO "User"(id,name,phone,"passwordHash") VALUES($1,'Simulated owner',$2,$3)`,[uid,phoneId,await bcrypt.hash(password,10)])
  await db.query(`INSERT INTO "Citizen"(id,"userId") VALUES($1,$2)`,[cid,uid])
  await db.query(`INSERT INTO "RoleGrant"(id,"userId",role) VALUES(gen_random_uuid(),$1,'CITIZEN')`,[uid])
  const citizen=(await call(null,'sessions',{phone:phoneId,password},201)).accessToken
  const dispatcher=socket(d),phone=socket(crew)
  const destinations=[],positions=[],ended=[]
  phone.on('tracking.destination',x=>destinations.push(x))
  dispatcher.on('tracking.position',x=>positions.push(x))
  dispatcher.on('tracking.ended',x=>ended.push(x))
  await until(()=>dispatcher.connected&&phone.connected)
  const run=await call(d,sim,{scenario:'scene',fixtureId:'A'})
  created.push([d,run.missionId])
  const mid=run.missionId,path='missions/'+mid+'/'
  assert.equal(run.state,'running')
  await call(citizen,path+'tracking',null,404)
  await db.query(`UPDATE "Incident" SET "requesterId"=$1 WHERE id=(SELECT "incidentId" FROM "Mission" WHERE id=$2) AND type='TRACKING_DEMO_A'`,[cid,mid])
  assert.equal((await call(citizen,path+'tracking')).sequence,'1')
  await call(citizen,path+'positions',null,403)
  const viewer=socket(citizen),seen=[]
  viewer.on('tracking.position',x=>seen.push(x))
  await until(()=>viewer.connected)
  assert.equal((await viewer.timeout(3000).emitWithAck('tracking.subscribe',{missionId:mid})).ok,true)
  const sub=await dispatcher.timeout(3000).emitWithAck('tracking.subscribe',{missionId:mid})
  assert.equal(sub.ok,true)
  assert.equal(sub.data.sequence,'1')
  await until(()=>destinations.some(x=>x.missionId===mid))
  const dest=await call(crew,path+'destination')
  await call(crew,path+'destination/ack',{assignmentId:dest.assignmentId,destinationVersion:dest.destinationVersion})
  await call(other,path+'tracking',null,404)
  await call(hospital,path+'tracking',null,404)
  await call(d,path+'destination',null,403)
  const first=await call(d,path+'route?leg=scene')
  assert.ok(first.distanceM>0&&first.durationS>0&&first.polyline.coordinates.length>2)
  const b=await call(d,sim,{scenario:'scene',fixtureId:'B'})
  created.push([d,b.missionId])
  const fleet=await call(d,'tracking/vehicles?q=TRK-')
  assert.equal(fleet.items.length,2)
  const vehicle=fleet.items.find(r=>r.missionId===mid).vehicleId
  const details=await call(d,'tracking/vehicles/'+vehicle+'?missionId='+mid)
  assert.equal(details.vehicle.id,vehicle)
  await call(citizen,'tracking/vehicles/'+vehicle+'?missionId='+mid,null,404)
  await until(()=>positions.some(x=>x.sequence==='2'))
  await until(()=>seen.some(x=>x.sequence==='2'))
  const fix2=seen.find(x=>x.sequence==='2')
  assert.deepEqual(fix2.point,positions.find(x=>x.sequence==='2').point)
  assert.ok(Date.now()-Date.parse(fix2.capturedAt)<3000)
  await until(async()=>!!(await call(d,path+'route')).distanceM)
  const second=await call(d,path+'route')
  assert.ok(second.distanceM<first.distanceM&&second.durationS<first.durationS)
  const action=(action,version)=>call(d,sim+'/'+mid+'/actions',{action,version})
  await action('pause',1)
  await wait(5100)
  assert.equal((await call(d,path+'tracking')).sequence,'2')
  await action('resume',2)
  await until(()=>positions.some(x=>x.sequence==='3'))
  await action('stop',3)
  console.log('socket, destination, multiple vehicles, road ETA and pause/resume passed')
  const fix={assignmentId:run.assignmentId,sequence:'5',capturedAt:new Date().toISOString(),point:{type:'Point',coordinates:[73.106,30.67]}}
  const post=(token,body,status)=>call(token,path+'positions',body,status)
  await post(d,fix,403)
  await post(other,fix,404)
  await post(crew,{...fix,sequence:'-1'},422)
  assert.equal((await post(crew,fix)).current,true)
  assert.equal((await post(crew,fix)).duplicate,true)
  await post(crew,{...fix,accuracyM:4},409)
  assert.equal((await post(crew,{...fix,sequence:'4',capturedAt:new Date(Date.now()-5000).toISOString()})).current,false)
  assert.equal((await call(d,path+'tracking')).sequence,'5')
  assert.equal((await call(d,path+'route')).degraded,true)
  const page=await call(d,path+'positions?limit=2')
  assert.equal(page.items.length,2)
  assert.equal((await call(crew,path+'positions?cursor='+encodeURIComponent(page.nextCursor))).items.length,3)
  await action('close',4)
  await call(citizen,path+'tracking',null,404)
  const cleared=await db.query(`SELECT FROM "Vehicle" WHERE id=$1 AND "currentPoint" IS NULL AND "currentPositionId" IS NULL`,[vehicle])
  assert.equal(cleared.rowCount,1)
  assert.equal((await db.query('SELECT FROM "RouteEstimate" WHERE "missionId"=$1',[mid])).rowCount,0)
  console.log('receiving hospital, citizen ownership and receipt within 3s passed')
  await until(()=>ended.some(x=>x.missionId===mid))
  await call(d,path+'tracking',null,404)
  await call(d,path+'positions',null,404)
  await post(crew,fix,404)
  assert.equal((await dispatcher.timeout(3000).emitWithAck('tracking.subscribe',{missionId:mid})).ok,false)
  console.log('ordering, authorization, failure, history, closure and eviction passed')
}catch(e){
  console.log('failed',step,e.name,e.message.startsWith('status ')?e.message:'check',e.stack.split('\n').find(x=>x.includes('integration.mjs'))?.slice(-16))
  process.exitCode=1
}finally{
  for(const [token,id] of created)try{await call(token,sim+'/'+id+'/close',{})}catch{}
  for(const s of sockets)s.disconnect()
  await hub.close()
  await portal.close()
  await db.end()
}
