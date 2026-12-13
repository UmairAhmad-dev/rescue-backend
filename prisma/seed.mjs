import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'

const id = label => createHash('sha256').update('rescue-simulation-v1:'+label).digest('hex').slice(0,32)
export async function seed(db,expected,localPasswords) {
  const q=(text,args)=>db.query(text,args)
  const {rows:[target]}=await q("SELECT current_database() db, inet_server_addr() IN ('127.0.0.1','::1') AS local")
  const local = expected==='rescue_iq' && process.env.NODE_ENV==='development' &&
    process.env.RIQ_SEED_TARGET==='rescue_iq' && localPasswords?.length===8
  assert(target.local && target.db===expected && (local || /^riq_phase2a_[a-f0-9]{10}$/.test(expected)))
  if(local) {
    const {rows:[identity]}=await q("SELECT current_user LIKE 'riq_runtime_%' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AS ok FROM pg_roles WHERE rolname=current_user")
    assert(identity.ok)
  }
  await q('BEGIN')
  try {
    await q('SELECT pg_advisory_xact_lock(7262911)')
    if((await q('SELECT FROM "AuditEntry" WHERE id=$1 AND action=$2',[id('seed'),'SIMULATED_SEED_V1'])).rowCount){
      await q('COMMIT')
      console.log('Existing simulated batch preserved')
      return
    }
    const account=async (n,role,hospital=null,station=null)=>{
      const password=local ? localPasswords[n-1] : process.env.RIQ_DEMO_PASSWORD || randomBytes(32).toString('hex')
      assert(password.length>=12 && Buffer.byteLength(password)<=72)
      const hash=await bcrypt.hash(password,12)
      await q('INSERT INTO "User"(id,phone,"passwordHash",name) VALUES ($1,$2,$3,$4)',
        [id('user'+n),'SIM-USER-'+n,hash,'Simulated '+role+' '+n])
      await q('INSERT INTO "RoleGrant"(id,"userId",role,"hospitalId","stationId") VALUES($1,$2,$3,$4,$5)',
        [id('grant'+n),id('user'+n),role,hospital,station])
      return id('grant'+n)
    }
    for(const n of [1,2]){
      const h=id('hospital'+n)
      await q(`INSERT INTO "Hospital"(id,code,name,address,ownership,point)
        VALUES($1,$2,$3,$4,'PUBLIC',ST_SetSRID(ST_MakePoint($5,30.6),4326))`,
        [h,'SIM-H'+n,n===1?'Simulation North Hospital':'Simulation South Hospital','Fictional campus '+n,73+n/100])
      const author=await account(n*2-1,'HOSPITAL_ADMIN',h)
      await account(n*2,'HOSPITAL_STAFF',h)
      await q(`INSERT INTO "CapacityUpdate"(id,"hospitalId","authorId","emergencyStatus",revision)
        VALUES($1,$2,$3,$4,1)`,[id('capacity'+n),h,author,n===1?'NORMAL':'LIMITED'])
      for(const [name,total,free] of [['Emergency',20,7],['ICU',8,2],['General ward',40,18],['Trauma',10,4]]){
        await q('INSERT INTO "Department"(id,"hospitalId",name,specialty,"totalBeds") VALUES($1,$2,$3,$3,$4)',
          [id(name+n),h,name,total])
        await q('INSERT INTO "BedCount"(id,"updateId","departmentId","totalBeds","freeBeds") VALUES($1,$2,$3,$4,$5)',
          [id('beds'+name+n),id('capacity'+n),id(name+n),total,free-n+1])
      }
    }
    await q(`INSERT INTO "Station"(id,code,name,coverage) VALUES($1,'SIM-ST','Simulated base',
       ST_GeomFromText('MULTIPOLYGON(((72 29,74 29,74 32,72 32,72 29)))',4326))`,[id('station')])
    const dispatcher=await account(5,'DISPATCHER',null,id('station'))
    for(const n of [1,2,3]){
      const h=id('hospital'+(n===2?2:1))
      const crew=await account(n+5,'CREW',null,id('station'))
      await q(`INSERT INTO "Vehicle"(id,code,"stationId",kind,state)
        VALUES($1,$2,$3,'AMBULANCE','ON_MISSION')`,[id('vehicle'+n),'SIM-A'+n,id('station')])
      await q(`INSERT INTO "Incident"(id,"dispatcherId","stationId","callerPhone",type,point,"reportedAt",severity,state)
        VALUES($1,$2,$3,$4,'SIMULATED',ST_SetSRID(ST_MakePoint(73,30.5),4326),now(),$5,'MOVING_TO_HOSPITAL')`,
        [id('incident'+n),dispatcher,id('station'),Buffer.from('SIM'), 'P'+n])
      await q(`INSERT INTO "Mission"(id,"incidentId","vehicleId","assignedById","destinationId",state,"acceptedAt")
        VALUES($1,$2,$3,$4,$5,'PATIENT_LOADED',now())`,
        [id('mission'+n),id('incident'+n),id('vehicle'+n),dispatcher,h])
      await q('INSERT INTO "Assignment"(id,"missionId","crewId") VALUES($1,$2,$3)',[id('assignment'+n),id('mission'+n),crew])
      await q(`INSERT INTO "Handover"(id,"missionId","hospitalId","senderId","caseType",vitals,"firstAid",state,"sentAt","etaAt")
       VALUES($1,$2,$3,$4,$5,$6,$6,'SENT',now(),now()+$7::int*interval '1 minute')`,
       [id('handover'+n),id('mission'+n),h,id('assignment'+n),'Simulated incoming patient '+n,Buffer.from('SIMULATED ONLY'),5*n])
      await q(`INSERT INTO "Notification"(id,kind,"hospitalId","incidentId","missionId","handoverId")
        VALUES($1,'PRE_ARRIVAL',$2,$3,$4,$5)`,[id('notice'+n),h,id('incident'+n),id('mission'+n),id('handover'+n)])
    }
    await q(`INSERT INTO "AuditEntry"(id,action,"subjectType","subjectId") VALUES($1,'SIMULATED_SEED_V1','FixtureBatch',$1)`,[id('seed')])
    await q('COMMIT')
    console.log('Committed one simulated batch')
  } catch(e) { await q('ROLLBACK'); throw e }
}
