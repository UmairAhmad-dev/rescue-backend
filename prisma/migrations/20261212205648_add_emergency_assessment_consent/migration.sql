-- AlterTable
ALTER TABLE "emergencies" ADD COLUMN     "medicalInfoConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "medicalInfoConsentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "emergency_assessments" (
    "id" TEXT NOT NULL,
    "emergencyId" TEXT NOT NULL,
    "patientConscious" BOOLEAN,
    "breathingNormally" BOOLEAN,
    "severeBleeding" BOOLEAN,
    "immediateDanger" BOOLEAN,
    "additionalDetails" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "emergency_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "emergency_assessments_emergencyId_key" ON "emergency_assessments"("emergencyId");

-- AddForeignKey
ALTER TABLE "emergency_assessments" ADD CONSTRAINT "emergency_assessments_emergencyId_fkey" FOREIGN KEY ("emergencyId") REFERENCES "emergencies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
