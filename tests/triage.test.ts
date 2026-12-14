import { describe,expect,it } from "vitest";
import { evaluate,submission,version,type Answers } from "../src/modules/triage/engine.js";

const baseline={conscious:"yes",breathing:"normal",bleeding:"no",accidentType:"other"};
const cases:[string,string,Answers][]=[
  ["R1","P1",{conscious:"no"}],["R1","P1",{breathing:"absent"}],
  ["R2","P1",{bleeding:"yes"}],["R3","P1",{accidentType:"chest pain",sweating:"yes"}],
  ["R4","P1",{accidentType:"road accident",canMove:"no"}],
  ["R5","P1",{accidentType:"fire"}],["R6","P2",{breathing:"difficult"}],
  ["R7","P2",{accidentType:"poisoning"}],["R8","P2",{accidentType:"labour"}],
  ["R9","P2",{accidentType:"broken bone"}],["R10","P3",{accidentType:"minor injury"}],
  ["R11","P3",{accidentType:"stable transport only"}],["R12","P2",{conscious:"unknown"}]
];
describe("SRS prototype",()=>{
  it.each(cases)("%s recommends %s",(ruleCode,suggestedSeverity,input)=>{
    expect(evaluate({...baseline,...input})).toMatchObject({ruleCode,suggestedSeverity});
  });
  it("retains secondary matches without lowering priority",()=>{
    expect(evaluate({...baseline,accidentType:"chest pain",breathing:"difficult"}))
      .toMatchObject({matchedCodes:["R3","R6","R12"],suggestedSeverity:"P1",status:"INCOMPLETE"});
  });
  it("blocks low priority for missing, unknown or contradictory answers",()=>{
    for(const a of [{},{accidentType:"minor injury"},{...baseline,accidentType:"stable transport only",bleeding:"unknown"}]){
      expect(evaluate(a)).toMatchObject({ruleCode:"R12",status:"INCOMPLETE"});
    }
    expect(evaluate({...baseline,accidentType:"stable transport only",breathing:"absent"}).ruleCode).toBe("R1");
  });
  it("rejects hidden or invalid fields",()=>{
    for(const answers of [{...baseline,sweating:"yes"},{diagnosis:"none"},{breathing:"yes"}])
      expect(submission.safeParse({checkRevision:1,ruleVersion:version,answers}).success).toBe(false);
  });
});
