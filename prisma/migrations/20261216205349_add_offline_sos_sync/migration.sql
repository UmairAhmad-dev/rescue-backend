-- CreateEnum
CREATE TYPE "SubmissionSource" AS ENUM ('ONLINE', 'OFFLINE_SYNC');

-- CreateEnum
CREATE TYPE "OfflineCallStatus" AS ENUM ('NOT_APPLICABLE', 'REPORTED', 'NOT_REPORTED', 'UNKNOWN');

-- AlterTable
ALTER TABLE "emergencies" ADD COLUMN     "dispatchEligible" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "offlineCallStatus" "OfflineCallStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
ADD COLUMN     "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "submissionSource" "SubmissionSource" NOT NULL DEFAULT 'ONLINE';

-- CreateIndex
CREATE INDEX "emergencies_dispatchEligible_createdAt_idx" ON "emergencies"("dispatchEligible", "createdAt");

-- CreateIndex
CREATE INDEX "emergencies_submissionSource_idx" ON "emergencies"("submissionSource");
