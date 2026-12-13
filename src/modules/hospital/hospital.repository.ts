import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { HospitalRegistration } from "./hospital.validation.js";

// Caller owns the transaction and must authorize directory registration first.
export async function insertHospital(tx: PoolClient, input: HospitalRegistration) {
  const [longitude, latitude] = input.point.coordinates;
  const result = await tx.query<{ id: string; version: number }>(
    `INSERT INTO "Hospital" (id, code, name, address, ownership, point)
     VALUES ($1,$2,$3,$4,$5,ST_SetSRID(ST_MakePoint($6,$7),4326))
     RETURNING id, version`,
    [randomUUID(), input.code, input.name, input.address, input.ownership, longitude, latitude],
  );
  return result.rows[0]!;
}

// Session ID comes from verified JWT claims, never from the request body.
// Recheck in the writing transaction, even after initial route authorization.
export async function hospitalMember(tx: PoolClient, sessionId: string, userId: string,
  hospitalId: string, adminOnly: boolean) {
  const result = await tx.query<{ id: string }>(
    `SELECT g.id FROM "Session" s JOIN "User" u ON u.id=s."userId"
     JOIN "RoleGrant" g ON g."userId"=u.id JOIN "Hospital" h ON h.id=g."hospitalId"
     WHERE s.id=$1 AND u.id=$2 AND h.id=$3 AND h.ownership='PUBLIC'
       AND s."revokedAt" IS NULL AND s."expiresAt">now()
       AND s."lastActiveAt">now()-interval '30 minutes'
       AND u."disabledAt" IS NULL AND g."endedAt" IS NULL AND g."grantedAt"<=now()
       AND (g.role='HOSPITAL_ADMIN' OR (NOT $4::boolean AND g.role='HOSPITAL_STAFF'))
     ORDER BY (g.role='HOSPITAL_ADMIN') DESC LIMIT 1 FOR SHARE OF s,u,g`,
    [sessionId,userId,hospitalId,adminOnly],
  );
  return result.rows[0]?.id ?? null;
}
