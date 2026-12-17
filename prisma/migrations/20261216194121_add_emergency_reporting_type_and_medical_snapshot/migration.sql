-- CreateEnum
CREATE TYPE "ReportingType" AS ENUM ('SELF', 'SOMEONE_ELSE');

-- AlterTable
ALTER TABLE "emergencies" ADD COLUMN     "patientMedicalSnapshot" JSONB,
ADD COLUMN     "reportingType" "ReportingType" NOT NULL DEFAULT 'SELF';

-- CreateIndex
CREATE INDEX "emergencies_reportingType_idx" ON "emergencies"("reportingType");
