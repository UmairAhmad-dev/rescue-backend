import type {Server,Socket} from "socket.io";
import type {PoolClient} from "pg";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {verifySessionToken} from "../../platform/auth/sessions.js";
import {access,active,destination,granted,scope,snapshot,transaction,valid,type Identity} from "./access.js";
import {estimate,type Tracking} from "./service.js";

export function trackingLive(service:Tracking,secret:string){
  const pool=service.pool;
  const clients=new Set<()=>void>();
  const refresh=()=>{for(const update of clients)update()};
  service.changed=refresh;
  let timer:NodeJS.Timeout|undefined,listener:PoolClient|undefined,stopped=false;

  function connect(socket:Socket){
    const user:Identity=socket.data.identity;
    const seen=new Map<string,string[]>(),sent=new Map<string,number>();
    let busy=false,dirty=false,fleet="";
    const pending=new Set<string>();
    async function publish(id:string,initial=false){
      return transaction(pool,async tx=>{
        const c=await access(tx,id,user,true);
        const snap=snapshot(c),eta=await estimate(tx,c);
        if(!seen.has(id)||!socket.connected)return;
        const previous=seen.get(id)!;
        const current=[snap.version+":"+c.revision,snap.freshness,eta.asOf?.toISOString()+":"+eta.degraded];
        seen.set(id,current);
        const data={...snap,etaSeconds:eta.durationS};
        if(!initial){
          if(current[0]!==previous[0])socket.emit("tracking.position",{...data,eventId:randomUUID()});
          if(current[1]!==previous[1])socket.emit("tracking.freshness",{missionId:id,version:snap.version,
            ageSeconds:snap.ageSeconds,freshness:snap.freshness,eventId:randomUUID()});
          if(current[2]!==previous[2])socket.emit("tracking.eta",{missionId:id,version:snap.version,
            etaSeconds:eta.durationS,degraded:eta.degraded,asOf:eta.asOf,eventId:randomUUID()});
        }
        return data;
      });
    }
    async function sweep(){
      if(busy){dirty=true;return}
      busy=true;
      try{
        if(!await valid(pool,user))throw Error();
        const visible=await pool.query(scope+" ORDER BY m.id",[user.sub]);
        const signature=visible.rows.map(r=>r.id).join(",");
        if(signature!==fleet){
          fleet=signature;
          socket.emit("tracking.fleetChanged",{eventId:randomUUID()});
        }
        for(const id of seen.keys()){
          if(pending.has(id))continue;
          try{await publish(id)}
          catch{
            seen.delete(id);
            socket.emit("tracking.ended",{missionId:id,reason:"NO_LONGER_ACTIVE_OR_AUTHORIZED"});
          }
        }
        const assignments=await pool.query(`SELECT DISTINCT m.id FROM "Assignment" a JOIN "RoleGrant" g ON g.id=a."crewId"
          JOIN "Mission" m ON m.id=a."missionId" JOIN "Incident" i ON i.id=m."incidentId"
          WHERE ${active} AND ${granted} AND g.role='CREW' AND a."endedAt" IS NULL AND a."startedAt"<=now()`,[user.sub]);
        for(const {id} of assignments.rows){
          await transaction(pool,async tx=>{
            const c=await access(tx,id,user,true);
            const target=destination(c);
            const key=target.assignmentId+":"+c.revision;
            if(!target.navigationRequired||Date.now()-(sent.get(key)??0)<10000)return;
            if((await tx.query(`SELECT FROM "RequestReceipt" WHERE "actorId"=$1 AND operation='tracking.destination' AND key=$2`,
              [user.sub,key])).rowCount)return;
            sent.set(key,Date.now());
            socket.emit("tracking.destination",{...target,eventId:randomUUID()});
          });
        }
      }catch{socket.emit("access.revoked",{reason:"REVALIDATE"});socket.disconnect(true)}
      finally{busy=false;if(dirty&&socket.connected){dirty=false;queueMicrotask(update)}}
    }
    const update=()=>void sweep();
    clients.add(update);
    socket.on("disconnect",()=>{clients.delete(update);seen.clear()});
    for(const event of ["subscribe","unsubscribe"]){
      socket.on("tracking."+event,async(body,ack)=>{
        if(typeof ack!=="function")return;
        const parsed=z.guid().safeParse(body?.missionId);
        if(!parsed.success)return ack({ok:false});
        const id=parsed.data;
        if(event==="unsubscribe"){seen.delete(id);return ack({ok:true})}
        if(pending.has(id)||(seen.size>=100&&!seen.has(id)))return ack({ok:false});
        pending.add(id);
        seen.set(id,[]);
        try{
          const data=await publish(id,true);
          ack(data?{ok:true,data}:{ok:false});
        }catch{seen.delete(id);ack({ok:false})}finally{pending.delete(id)}
      });
    }
    update();
  }
  function attach(io:Server){
    const ns=io.of("/tracking");
    ns.use(async(socket,next)=>{
      try{
        const token=socket.handshake.auth.token??socket.handshake.headers.cookie?.match(/(?:^|; *)riq=([^;]+)/)?.[1];
        const user=verifySessionToken(token,secret);
        if(!await valid(pool,user))throw Error();
        socket.data.identity=user;
        next();
      }catch{next(Error("SESSION_REQUIRED"))}
    });
    ns.on("connection",connect);
    void pool.connect().then(async db=>{
      if(stopped){db.release();return}
      listener=db;
      db.on("notification",refresh);
      db.once("error",()=>{if(listener===db){listener=undefined;db.release(true)}});
      await db.query("LISTEN riq_tracking");
    }).catch(()=>console.warn("Tracking using periodic revalidation"));
    timer=setInterval(refresh,1000);
    timer.unref();
  }
  return {attach,stop(){stopped=true;clearInterval(timer);listener?.release(true);listener=undefined;clients.clear()}};
}
