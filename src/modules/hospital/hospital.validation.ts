import { z } from "zod";

const label = z.string().trim().min(1);
const beds = z.int().min(0).max(2147483647);

export const hospitalRegistration = z.strictObject({
  code: label,
  name: label,
  address: label,
  ownership: z.enum(["PUBLIC", "PRIVATE"]),
  point: z.strictObject({
    type: z.literal("Point"),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
});

export const departmentInput = z.strictObject({
  name: label, specialty: label, totalBeds: beds,
});

// Provisional labels pending team confirmation. Busy is a separate advisory.
export const capacityInput = z.strictObject({
  emergencyStatus: z.enum(["NORMAL", "LIMITED"]),
  beds: z.array(z.strictObject({ departmentId: z.guid(), freeBeds: beds })).min(1),
}).refine(({ beds }) => new Set(beds.map(b => b.departmentId)).size === beds.length,
  "Provide each department once.");

export type HospitalRegistration = z.infer<typeof hospitalRegistration>;
