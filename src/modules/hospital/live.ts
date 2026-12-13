import type { Server, Socket } from "socket.io";
import type { Pool } from "pg";
import { z } from "zod";
import { verifySessionToken } from "../../platform/auth/sessions.js";
import { hospitalMember } from "./hospital.repository.js";

export function hospitalHub(pool: Pool, secret: string) {
  const subscriptions = new Map<Socket, {h:string;sid:string;sub:string}>();
  let sweep: NodeJS.Timeout | undefined;
  let clock: NodeJS.Timeout | undefined;

  async function allowed(socket:Socket) {
    const sub=subscriptions.get(socket);
    if(!sub)return false;
    const tx=await pool.connect();
    try {
      return !!await hospitalMember(tx,sub.sid,sub.sub,sub.h,false);
    } finally { tx.release(); }
  }

  async function deliver(h?:string,events:string[]=[]){
    await Promise.all([...subscriptions].map(async ([socket,s])=>{
      if(h && h!==s.h)return;
      if(!await allowed(socket).catch(()=>false)){
        socket.emit("access.revoked");
        socket.disconnect(true);
      } else if(socket.connected){
        for(const event of events)socket.emit(event,{hospitalId:s.h});
      }
    }));
  }

  // One immutable reminder per hospital, capacity revision and elapsed two-hour window.
  async function remind(){
    const tx=await pool.connect();
    try{
      await tx.query("BEGIN");
      const lock=await tx.query("SELECT pg_try_advisory_xact_lock(6021401) acquired");
      if(!lock.rows[0].acquired){await tx.query("ROLLBACK");return;}
      const {rows}=await tx.query(`WITH latest AS (
        SELECT DISTINCT ON ("hospitalId") "hospitalId",revision,"recordedAt"
        FROM "CapacityUpdate" ORDER BY "hospitalId",revision DESC
      ), due AS (
        SELECT c.*,floor(extract(epoch FROM now()-c."recordedAt")/7200)::int period
        FROM latest c JOIN "Hospital" h ON c."hospitalId"=h.id WHERE h.ownership='PUBLIC'
      )
      INSERT INTO "Notification"(id,kind,"hospitalId",message)
      SELECT gen_random_uuid(),'CAPACITY_REMINDER',d."hospitalId",'Capacity check due'
      FROM due d WHERE period>=1 AND NOT EXISTS(
        SELECT FROM "Notification" n WHERE n."hospitalId"=d."hospitalId" AND n.kind='CAPACITY_REMINDER'
        AND n."createdAt">=d."recordedAt"+period*interval '2 hours')
      RETURNING "hospitalId"`);
      await tx.query("COMMIT");
      for(const r of rows)void deliver(r.hospitalId,["capacity.reminder"]);
    }catch(error){await tx.query("ROLLBACK");throw error;}
    finally{tx.release();}
  }

  function attach(io:Server){
    io.use(async(socket,next)=>{
      try{
        const h=z.guid().parse(socket.handshake.auth.hospitalId);
        const token=socket.handshake.auth.token ?? socket.handshake.headers.cookie?.match(/(?:^|; *)riq=([^;]+)/)?.[1];
        const {sid,sub}=verifySessionToken(token,secret);
        subscriptions.set(socket,{h,sid,sub});
        socket.conn.once("close",()=>subscriptions.delete(socket));
        if(!await allowed(socket))throw Error();
        next();
      }catch{
        subscriptions.delete(socket);
        next(new Error("Hospital access denied"));
      }
    });
    io.on("connection",socket=>{
      socket.once("disconnect",()=>subscriptions.delete(socket));
    });
    sweep=setInterval(()=>void deliver(),10000);
    const tick=()=>void remind().catch(()=>console.error("Hospital reminder check failed"));
    clock=setInterval(tick,60000);
    tick();
  }
  return {attach,deliver,remind,stop(){clearInterval(sweep);clearInterval(clock)}};
}
