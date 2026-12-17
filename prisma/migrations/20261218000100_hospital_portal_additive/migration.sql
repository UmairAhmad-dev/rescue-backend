-- Additive hospital portal tables. Existing citizen, emergency and ambulance tables are untouched.
CREATE TYPE "HospitalStaffRole" AS ENUM ('ADMIN', 'STAFF');
CREATE TYPE "HospitalHandoverStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED');

CREATE TABLE "hospitals" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "totalBeds" INTEGER NOT NULL DEFAULT 0,
  "availableBeds" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hospitals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "hospital_users" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "staffRole" "HospitalStaffRole" NOT NULL DEFAULT 'STAFF',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hospital_users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "hospital_handovers" (
  "id" TEXT NOT NULL,
  "emergencyId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "assignedBy" TEXT NOT NULL,
  "status" "HospitalHandoverStatus" NOT NULL DEFAULT 'PENDING',
  "hospitalNote" TEXT,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hospital_handovers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "hospitals_code_key" ON "hospitals"("code");
CREATE INDEX "hospitals_isActive_name_idx" ON "hospitals"("isActive", "name");
CREATE UNIQUE INDEX "hospital_users_userId_key" ON "hospital_users"("userId");
CREATE INDEX "hospital_users_hospitalId_staffRole_idx" ON "hospital_users"("hospitalId", "staffRole");
CREATE UNIQUE INDEX "hospital_handovers_emergencyId_key" ON "hospital_handovers"("emergencyId");
CREATE INDEX "hospital_handovers_hospitalId_status_assignedAt_idx" ON "hospital_handovers"("hospitalId", "status", "assignedAt");

ALTER TABLE "hospital_users"
  ADD CONSTRAINT "hospital_users_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hospital_users"
  ADD CONSTRAINT "hospital_users_hospitalId_fkey"
  FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hospital_handovers"
  ADD CONSTRAINT "hospital_handovers_emergencyId_fkey"
  FOREIGN KEY ("emergencyId") REFERENCES "emergencies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hospital_handovers"
  ADD CONSTRAINT "hospital_handovers_hospitalId_fkey"
  FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
