import { z } from "zod";

export const version = "srs-prototype-1";
export const notice = "Simulation only. This suggestion is not a medical diagnosis. Rescue 1122 review pending.";
const yesNo = ["yes","no","unknown"];
export const questions = [
  {code:"conscious",prompt:"Awake and responding?",options:yesNo},
  {code:"breathing",prompt:"Breathing",options:["normal","difficult","absent","unknown"]},
  {code:"bleeding",prompt:"Heavy bleeding that will not stop?",options:yesNo},
  {code:"accidentType",prompt:"Emergency type",options:["road accident","chest pain","fire","collapse","trapped","snake bite","poisoning","labour","pregnancy problem","broken bone","minor injury","stable transport only","other","unknown"]},
  {code:"canMove",prompt:"Can the patient move?",options:yesNo,when:"road accident"},
  {code:"sweating",prompt:"Sweating?",options:yesNo,when:"chest pain"},
];
export type Answers = Record<string,string>;
export const submission = z.strictObject({
  checkRevision:z.number().int().positive(),ruleVersion:z.literal(version),
  answers:z.record(z.string(),z.string()).refine(a=>Object.entries(a).every(([key,v])=>
    questions.some(q=>q.code===key && q.options.includes(v) && (!q.when || a.accidentType===q.when))))
});
type Level = "P1"|"P2"|"P3";
// Each alternative is a conjunction. Rule order is the tie breaker within a priority.
function rule(code:string,severity:Level,reason:string,any:Answers[],services=["AMBULANCE"]){
  return {code,severity,reason,any,services};
}
const types=(...names:string[])=>names.map(accidentType=>({accidentType}));
const stable={conscious:"yes",breathing:"normal",bleeding:"no"};
export const rules=[
  rule("R1","P1","Absent breathing or no response",[{breathing:"absent"},{conscious:"no"}]),
  rule("R2","P1","Uncontrolled heavy bleeding",[{bleeding:"yes"}]),
  rule("R3","P1","Chest pain with sweating or short breath",[{accidentType:"chest pain",sweating:"yes"},{accidentType:"chest pain",breathing:"difficult"}]),
  rule("R4","P1","Road accident with loss of response or movement",[{accidentType:"road accident",conscious:"no"},{accidentType:"road accident",canMove:"no"}]),
  rule("R5","P1","Fire, building collapse or entrapment",types("fire","collapse","trapped")),
  rule("R6","P2","Awake with difficulty breathing",[{conscious:"yes",breathing:"difficult"}]),
  rule("R7","P2","Snake bite or poisoning reported",types("snake bite","poisoning")),
  rule("R8","P2","Labour or pregnancy problem reported",types("labour","pregnancy problem")),
  rule("R9","P2","Broken bone with normal breathing and no heavy bleeding while awake",[{...stable,accidentType:"broken bone"}],["RESCUE_BIKE","AMBULANCE"]),
  rule("R10","P3","Minor injury with normal breathing while awake",[{...stable,accidentType:"minor injury"}],["RESCUE_BIKE"]),
  rule("R11","P3","Stable transport only",[{...stable,accidentType:"stable transport only"}],["CAB_AMBULANCE"]),
  rule("R12","P2","Insufficient information for classification. Dispatcher review required.",[],[])
];

export function evaluate(a:Answers){
  const matches=rules.filter(r=>r.any.some(group=>Object.entries(group).every(([k,v])=>a[k]===v)));
  const incomplete=!matches.length || questions.some(q=>(!q.when||q.when===a.accidentType)&&(!a[q.code]||a[q.code]==="unknown"));
  if(incomplete)matches.push(rules[11]!);
  const winner=matches[0]!;
  return {status:incomplete?"INCOMPLETE":"RECOMMENDED",ruleCode:winner.code,
    suggestedSeverity:winner.severity,services:winner.services,reason:winner.reason,
    matchedCodes:matches.map(r=>r.code),ruleVersion:version,notice};
}
