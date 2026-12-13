import { it, expect } from "vitest";
import { capacityInput, departmentInput, hospitalRegistration } from "../src/modules/hospital/hospital.validation.js";

it("requires registration code, address and a valid point", () => {
  const data = { name: "Sim", ownership: "PUBLIC", point: { type: "Point", coordinates: [73,30] } };
  expect(hospitalRegistration.safeParse(data).success).toBe(false);
  const complete = { ...data, code: "SIM", address: "Test" };
  expect(hospitalRegistration.safeParse(complete).success).toBe(true);
  expect(hospitalRegistration.safeParse({ ...complete, point: { type: "Point", coordinates: [73,91] } }).success).toBe(false);
});

it("distinguishes zero from absent beds and rejects duplicates", () => {
  const row = { departmentId: "e3ed69dc-2471-4d22-9c50-921b9d4e8170", freeBeds: 0 };
  const data = { emergencyStatus: "NORMAL", beds: [row] };
  expect(capacityInput.safeParse(data).success).toBe(true);
  for (const beds of [[], [row,row], [{ ...row, freeBeds: -1 }], [{departmentId: row.departmentId}]])
    expect(capacityInput.safeParse({ ...data, beds }).success).toBe(false);
  expect(departmentInput.safeParse({name:"ER",specialty:"ER",totalBeds:-1}).success).toBe(false);
});
