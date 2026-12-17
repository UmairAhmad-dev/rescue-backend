-- CreateEnum
CREATE TYPE "AmbulanceStatus" AS ENUM ('AVAILABLE', 'ASSIGNED', 'ON_DUTY', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "ambulances" (
    "id" TEXT NOT NULL,
    "vehicleNumber" TEXT NOT NULL,
    "callSign" TEXT,
    "vehicleType" TEXT NOT NULL DEFAULT 'AMBULANCE',
    "driverName" TEXT NOT NULL,
    "driverPhone" TEXT NOT NULL,
    "status" "AmbulanceStatus" NOT NULL DEFAULT 'AVAILABLE',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "currentLatitude" DOUBLE PRECISION,
    "currentLongitude" DOUBLE PRECISION,
    "lastLocationAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ambulances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ambulance_assignments" (
    "id" TEXT NOT NULL,
    "ambulanceId" TEXT NOT NULL,
    "emergencyId" TEXT NOT NULL,
    "assignedBy" TEXT NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "notes" TEXT,

    CONSTRAINT "ambulance_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ambulance_locations" (
    "id" TEXT NOT NULL,
    "ambulanceId" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ambulance_locations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ambulances_vehicleNumber_key" ON "ambulances"("vehicleNumber");

-- CreateIndex
CREATE INDEX "ambulances_status_isActive_idx" ON "ambulances"("status", "isActive");

-- CreateIndex
CREATE INDEX "ambulance_assignments_ambulanceId_status_idx" ON "ambulance_assignments"("ambulanceId", "status");

-- CreateIndex
CREATE INDEX "ambulance_assignments_emergencyId_status_idx" ON "ambulance_assignments"("emergencyId", "status");

-- CreateIndex
CREATE INDEX "ambulance_assignments_assignedAt_idx" ON "ambulance_assignments"("assignedAt");

-- CreateIndex
CREATE INDEX "ambulance_locations_ambulanceId_recordedAt_idx" ON "ambulance_locations"("ambulanceId", "recordedAt");

-- AddForeignKey
ALTER TABLE "ambulance_assignments" ADD CONSTRAINT "ambulance_assignments_ambulanceId_fkey" FOREIGN KEY ("ambulanceId") REFERENCES "ambulances"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ambulance_assignments" ADD CONSTRAINT "ambulance_assignments_emergencyId_fkey" FOREIGN KEY ("emergencyId") REFERENCES "emergencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ambulance_locations" ADD CONSTRAINT "ambulance_locations_ambulanceId_fkey" FOREIGN KEY ("ambulanceId") REFERENCES "ambulances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
