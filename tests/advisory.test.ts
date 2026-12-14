import { afterEach, expect, it, vi } from "vitest";
import { advisory, compare } from "../src/modules/triage/advisory.js";
import { evaluate } from "../src/modules/triage/engine.js";

afterEach(()=>{vi.unstubAllGlobals(); vi.unstubAllEnvs()});

it("keeps the critical rule recommendation even on disagreement",async()=>{
  const answers={conscious:"no"};
  const rule=evaluate(answers);
  vi.stubGlobal("fetch",async()=>Response.json({priority:"P3",modelVersion:"Decision Tree@sim1-0123456789",status:"predicted"}));
  const ml=await advisory(answers);
  expect(compare(rule.suggestedSeverity,ml.modelSeverity)).toBe("disagree");
  expect(rule.suggestedSeverity).toBe("P1");
  expect(compare("P2","P2")).toBe("agree");
});

it("bounds a hanging request",async()=>{
  vi.stubGlobal("fetch",(_:URL,{signal}:RequestInit)=>new Promise((_,reject)=>{
    signal?.addEventListener("abort",()=>reject(signal.reason));
  }));
  expect((await advisory({})).modelSeverity).toBeNull();
});

it("rejects malformed responses, network failure and external endpoints",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(Response.json({priority:"P0"})).mockRejectedValueOnce(Error()));
  expect((await advisory({})).modelVersion).toBeNull();
  expect((await advisory({})).modelSeverity).toBeNull();
  vi.stubEnv("TRIAGE_ML_URL","https://example.invalid");
  expect((await advisory({})).modelSeverity).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});
