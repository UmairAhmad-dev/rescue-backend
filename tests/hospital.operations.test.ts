import { randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { open, seal } from "../src/modules/hospital/clinical.js";
import { simulationEnabled } from "../src/modules/hospital/simulation.js";
import { verifySessionToken } from "../src/platform/auth/sessions.js";
import jwt from "jsonwebtoken";

afterEach(()=>{vi.unstubAllEnvs();});

it("requires both the development environment and explicit simulation flag",()=>{
  vi.stubEnv("NODE_ENV","production");
  vi.stubEnv("HOSPITAL_SIMULATION","true");
  expect(simulationEnabled()).toBe(false);
  vi.stubEnv("NODE_ENV","development");
  vi.stubEnv("HOSPITAL_SIMULATION","false");
  expect(simulationEnabled()).toBe(false);
  vi.stubEnv("HOSPITAL_SIMULATION","true");
  expect(simulationEnabled()).toBe(true);
});

it("binds encrypted fields to a handover and refuses swapped or altered values",()=>{
  vi.stubEnv("HANDOVER_KEY",randomBytes(32).toString("hex"));
  const payload=seal("simulated measurement","a:vitals");
  expect(open(payload,"a:vitals")).toBe("simulated measurement");
  expect(open(payload,"b:vitals")).toBeNull();
  expect(open(payload,"a:firstAid")).toBeNull();
  payload.writeUInt8(payload.readUInt8(0)^1,0);
  expect(open(payload,"a:vitals")).toBeNull();
});

it("rejects expired or foreign bearer tokens on the shared verification path",()=>{
  const key=randomBytes(48).toString("hex");
  const id="11111111-2222-3333-4444-555555555555";
  const issue=(expiresIn:number,audience:string)=>jwt.sign({sid:id},key,{
    issuer:"rescue-iq",subject:id,expiresIn,audience,
  });
  expect(verifySessionToken(issue(60,"rescue-api"),key).sub).toBe(id);
  expect(()=>verifySessionToken(issue(-1,"rescue-api"),key)).toThrow();
  expect(()=>verifySessionToken(issue(60,"other"),key)).toThrow();
});
