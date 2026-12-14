import { z } from "zod";
import { version, type Answers } from "./engine.js";

const response=z.object({
  status:z.literal("predicted"),
  priority:z.enum(["P1","P2","P3"]),
  modelVersion:z.string().regex(/^(Decision Tree|Random Forest|Logistic Regression)@sim1-[a-f0-9]{10}$/)
});

// Only categorical simulation answers cross this boundary. Never send identity or tokens.
async function internal(path:string, answers?:Answers){
  const url=new URL(process.env.TRIAGE_ML_URL??"http://127.0.0.1:8001");
  if(url.protocol!=="http:"||!["127.0.0.1","[::1]"].includes(url.hostname)||url.username||url.password)
    throw new Error("Loopback service required");
  const res=await fetch(new URL(path,url.origin),{
    signal:AbortSignal.timeout(150),redirect:"error",
    ...(answers?{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({answers,ruleVersion:version})}:{})
  });
  if(!res.ok)throw new Error("Unavailable");
  return res.json();
}

export async function available(){
  try{return (await internal("/health")).status==="ready"}catch{return false}
}

export function compare(suggested:string,model:string|null){
  return !model?"unavailable":suggested===model?"agree":"disagree";
}

export async function advisory(answers:Answers){
  try{
    const prediction=response.parse(await internal("/predict",answers));
    return {modelSeverity:prediction.priority,modelVersion:prediction.modelVersion};
  }catch{
    return {modelSeverity:null,modelVersion:null};
  }
}
