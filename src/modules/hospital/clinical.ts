import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { ApiError } from "../../platform/http/errors.js";

function key(){
  const value=process.env.HANDOVER_KEY;
  if(!value || !/^[a-f0-9]{64}$/.test(value))throw new ApiError(503,"NO_KEY","Handover encryption unavailable.");
  return Buffer.from(value,"hex");
}
export function seal(text:string,label:string){
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key(),iv);
  cipher.setAAD(Buffer.from(label));
  const payload=Buffer.concat([cipher.update(text,"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),payload]);
}
export function open(value:Buffer,label:string){
  if(value.equals(Buffer.from("SIMULATED ONLY")))return "Simulated fixture · no clinical readings";
  if(value.length<29)return null;
  try{
    const cipher=createDecipheriv("aes-256-gcm",key(),value.subarray(0,12));
    cipher.setAAD(Buffer.from(label));
    cipher.setAuthTag(value.subarray(12,28));
    return Buffer.concat([cipher.update(value.subarray(28)),cipher.final()]).toString();
  }catch{return null;}
}

