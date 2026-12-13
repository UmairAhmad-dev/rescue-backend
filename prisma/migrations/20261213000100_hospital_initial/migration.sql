BEGIN;
-- Provision PostGIS as administrator before deploy, including in isolated replay databases.
DO $$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace
  WHERE e.extname='postgis' AND n.nspname='public') THEN
  RAISE EXCEPTION 'PostGIS in public is required before migration';
 END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND rolsuper) THEN
  RAISE EXCEPTION 'Use a non-superuser migration role';
 END IF;
END $$;

-- CreateSchema
-- public already exists and is administrator owned.

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CITIZEN', 'DISPATCHER', 'SUPERVISOR', 'CREW', 'HOSPITAL_STAFF', 'HOSPITAL_ADMIN', 'PROVIDER', 'SYSTEM_ADMIN');

-- CreateEnum
CREATE TYPE "IncidentState" AS ENUM ('REQUESTED', 'TRIAGED', 'DISPATCHED', 'ON_THE_WAY', 'AT_SCENE', 'MOVING_TO_HOSPITAL', 'AT_HOSPITAL', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('AMBULANCE', 'RESCUE_BIKE');

-- CreateEnum
CREATE TYPE "VehicleState" AS ENUM ('AVAILABLE', 'ASSIGNED', 'ON_MISSION', 'OUT_OF_SERVICE', 'OFF_DUTY');

-- CreateEnum
CREATE TYPE "MissionState" AS ENUM ('DISPATCHED', 'ACCEPTED', 'ON_THE_WAY', 'AT_SCENE', 'PATIENT_LOADED', 'AT_HOSPITAL', 'HANDOVER_DONE', 'COMPLETED', 'CANCELLED', 'BREAKDOWN');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('P1', 'P2', 'P3');

-- CreateEnum
CREATE TYPE "Service" AS ENUM ('AMBULANCE', 'RESCUE_BIKE', 'CAB_AMBULANCE');

-- CreateEnum
CREATE TYPE "Ownership" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "HandoverState" AS ENUM ('DRAFT', 'SENT', 'ACKNOWLEDGED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "NoticeKind" AS ENUM ('REQUEST', 'ASSIGNMENT', 'STATUS', 'PRE_ARRIVAL', 'MAJOR_INCIDENT', 'CAPACITY_REMINDER', 'MISSION_OVERDUE', 'OFFER', 'PROVIDER_REVIEW', 'TRANSPORT_REQUEST');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "disabledAt" TIMESTAMPTZ(3),
    "failures" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleGrant" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "stationId" UUID,
    "hospitalId" UUID,
    "grantedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "RoleGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "lastActiveAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Citizen" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "contacts" BYTEA,

    CONSTRAINT "Citizen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicalProfile" (
    "id" UUID NOT NULL,
    "citizenId" UUID NOT NULL,
    "payload" BYTEA NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MedicalProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consent" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "incidentId" UUID NOT NULL,
    "audience" "Role" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "revision" INTEGER NOT NULL,
    "changedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Consent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "coverage" geometry(MultiPolygon,4326) NOT NULL,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "stationId" UUID NOT NULL,
    "kind" "VehicleType" NOT NULL,
    "state" "VehicleState" NOT NULL DEFAULT 'OFF_DUTY',
    "currentPoint" geometry(Point,4326),
    "observedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" UUID NOT NULL,
    "requesterId" UUID,
    "dispatcherId" UUID,
    "stationId" UUID,
    "callerPhone" BYTEA NOT NULL,
    "type" TEXT NOT NULL,
    "point" geometry(Point,4326) NOT NULL,
    "address" TEXT,
    "reportedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" "IncidentState" NOT NULL DEFAULT 'REQUESTED',
    "severity" "Severity",
    "service" "Service",
    "duplicateOfId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "closedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mission" (
    "id" UUID NOT NULL,
    "incidentId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "assignedById" UUID NOT NULL,
    "destinationId" UUID,
    "state" "MissionState" NOT NULL DEFAULT 'DISPATCHED',
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMPTZ(3),
    "endedAt" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Mission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "crewId" UUID NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MissionEvent" (
    "id" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "state" "MissionState" NOT NULL,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MissionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hospital" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownership" "Ownership" NOT NULL,
    "point" geometry(Point,4326) NOT NULL,
    "address" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Hospital_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "totalBeds" INTEGER NOT NULL,
    "retiredAt" TIMESTAMPTZ(3),

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CapacityUpdate" (
    "id" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "emergencyStatus" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CapacityUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BedCount" (
    "id" UUID NOT NULL,
    "updateId" UUID NOT NULL,
    "departmentId" UUID NOT NULL,
    "totalBeds" INTEGER NOT NULL,
    "freeBeds" INTEGER NOT NULL,

    CONSTRAINT "BedCount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Advisory" (
    "id" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clearedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Advisory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Handover" (
    "id" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "hospitalId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "caseType" TEXT NOT NULL,
    "vitals" BYTEA NOT NULL,
    "firstAid" BYTEA NOT NULL,
    "etaAt" TIMESTAMPTZ(3),
    "state" "HandoverState" NOT NULL DEFAULT 'DRAFT',
    "sentAt" TIMESTAMPTZ(3),
    "acknowledgedAt" TIMESTAMPTZ(3),
    "arrivedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "confirmedById" UUID,
    "elapsedMs" BIGINT,

    CONSTRAINT "Handover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "kind" "NoticeKind" NOT NULL,
    "recipientId" UUID,
    "hospitalId" UUID,
    "incidentId" UUID,
    "missionId" UUID,
    "handoverId" UUID,
    "createdById" UUID,
    "message" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Acknowledgment" (
    "id" UUID NOT NULL,
    "notificationId" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Acknowledgment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEntry" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" UUID NOT NULL,
    "before" BYTEA,
    "after" BYTEA,
    "reason" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestReceipt" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "operation" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "bodyHash" TEXT NOT NULL,
    "resultId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outbox" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "aggregateId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "RoleGrant_userId_role_idx" ON "RoleGrant"("userId", "role");

-- CreateIndex
CREATE INDEX "RoleGrant_hospitalId_role_idx" ON "RoleGrant"("hospitalId", "role");

-- CreateIndex
CREATE INDEX "RoleGrant_stationId_role_idx" ON "RoleGrant"("stationId", "role");

-- CreateIndex
CREATE INDEX "Session_userId_expiresAt_idx" ON "Session"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Citizen_userId_key" ON "Citizen"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MedicalProfile_citizenId_key" ON "MedicalProfile"("citizenId");

-- CreateIndex
CREATE INDEX "Consent_profileId_idx" ON "Consent"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "Consent_incidentId_profileId_audience_revision_key" ON "Consent"("incidentId", "profileId", "audience", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "Station_code_key" ON "Station"("code");

-- CreateIndex
CREATE INDEX "Station_coverage_idx" ON "Station" USING GIST ("coverage");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_code_key" ON "Vehicle"("code");

-- CreateIndex
CREATE INDEX "Vehicle_stationId_state_idx" ON "Vehicle"("stationId", "state");

-- CreateIndex
CREATE INDEX "Vehicle_currentPoint_idx" ON "Vehicle" USING GIST ("currentPoint");

-- CreateIndex
CREATE INDEX "Incident_dispatcherId_idx" ON "Incident"("dispatcherId");

-- CreateIndex
CREATE INDEX "Incident_duplicateOfId_idx" ON "Incident"("duplicateOfId");

-- CreateIndex
CREATE INDEX "Incident_point_idx" ON "Incident" USING GIST ("point");

-- CreateIndex
CREATE INDEX "Incident_type_reportedAt_idx" ON "Incident"("type", "reportedAt");

-- CreateIndex
CREATE INDEX "Incident_stationId_state_idx" ON "Incident"("stationId", "state");

-- CreateIndex
CREATE INDEX "Incident_requesterId_reportedAt_idx" ON "Incident"("requesterId", "reportedAt");

-- CreateIndex
CREATE INDEX "Mission_assignedById_idx" ON "Mission"("assignedById");

-- CreateIndex
CREATE INDEX "Mission_incidentId_state_idx" ON "Mission"("incidentId", "state");

-- CreateIndex
CREATE INDEX "Mission_vehicleId_assignedAt_idx" ON "Mission"("vehicleId", "assignedAt");

-- CreateIndex
CREATE INDEX "Mission_destinationId_state_idx" ON "Mission"("destinationId", "state");

-- CreateIndex
CREATE INDEX "Assignment_crewId_endedAt_idx" ON "Assignment"("crewId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Assignment_missionId_crewId_startedAt_key" ON "Assignment"("missionId", "crewId", "startedAt");

-- CreateIndex
CREATE INDEX "MissionEvent_actorId_idx" ON "MissionEvent"("actorId");

-- CreateIndex
CREATE INDEX "MissionEvent_missionId_observedAt_idx" ON "MissionEvent"("missionId", "observedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Hospital_code_key" ON "Hospital"("code");

-- CreateIndex
CREATE INDEX "Hospital_point_idx" ON "Hospital" USING GIST ("point");

-- CreateIndex
CREATE INDEX "Hospital_ownership_idx" ON "Hospital"("ownership");

-- CreateIndex
CREATE INDEX "Department_specialty_idx" ON "Department"("specialty");

-- CreateIndex
CREATE UNIQUE INDEX "Department_hospitalId_name_key" ON "Department"("hospitalId", "name");

-- CreateIndex
CREATE INDEX "CapacityUpdate_authorId_idx" ON "CapacityUpdate"("authorId");

-- CreateIndex
CREATE INDEX "CapacityUpdate_hospitalId_recordedAt_idx" ON "CapacityUpdate"("hospitalId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CapacityUpdate_hospitalId_revision_key" ON "CapacityUpdate"("hospitalId", "revision");

-- CreateIndex
CREATE INDEX "BedCount_departmentId_idx" ON "BedCount"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "BedCount_updateId_departmentId_key" ON "BedCount"("updateId", "departmentId");

-- CreateIndex
CREATE INDEX "Advisory_authorId_idx" ON "Advisory"("authorId");

-- CreateIndex
CREATE INDEX "Advisory_hospitalId_clearedAt_idx" ON "Advisory"("hospitalId", "clearedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Handover_missionId_key" ON "Handover"("missionId");

-- CreateIndex
CREATE INDEX "Handover_senderId_idx" ON "Handover"("senderId");

-- CreateIndex
CREATE INDEX "Handover_confirmedById_idx" ON "Handover"("confirmedById");

-- CreateIndex
CREATE INDEX "Handover_hospitalId_state_sentAt_idx" ON "Handover"("hospitalId", "state", "sentAt");

-- CreateIndex
CREATE INDEX "Notification_incidentId_idx" ON "Notification"("incidentId");

-- CreateIndex
CREATE INDEX "Notification_missionId_idx" ON "Notification"("missionId");

-- CreateIndex
CREATE INDEX "Notification_createdById_idx" ON "Notification"("createdById");

-- CreateIndex
CREATE INDEX "Notification_hospitalId_createdAt_idx" ON "Notification"("hospitalId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_recipientId_createdAt_idx" ON "Notification"("recipientId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_handoverId_idx" ON "Notification"("handoverId");

-- CreateIndex
CREATE INDEX "Acknowledgment_staffId_idx" ON "Acknowledgment"("staffId");

-- CreateIndex
CREATE UNIQUE INDEX "Acknowledgment_notificationId_staffId_key" ON "Acknowledgment"("notificationId", "staffId");

-- CreateIndex
CREATE INDEX "AuditEntry_subjectType_subjectId_at_idx" ON "AuditEntry"("subjectType", "subjectId", "at");

-- CreateIndex
CREATE INDEX "AuditEntry_actorId_at_idx" ON "AuditEntry"("actorId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "RequestReceipt_actorId_operation_key_key" ON "RequestReceipt"("actorId", "operation", "key");

-- CreateIndex
CREATE INDEX "Outbox_publishedAt_createdAt_idx" ON "Outbox"("publishedAt", "createdAt");

-- AddForeignKey
ALTER TABLE "RoleGrant" ADD CONSTRAINT "RoleGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleGrant" ADD CONSTRAINT "RoleGrant_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleGrant" ADD CONSTRAINT "RoleGrant_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Citizen" ADD CONSTRAINT "Citizen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicalProfile" ADD CONSTRAINT "MedicalProfile_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "Citizen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consent" ADD CONSTRAINT "Consent_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "MedicalProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consent" ADD CONSTRAINT "Consent_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "Citizen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_dispatcherId_fkey" FOREIGN KEY ("dispatcherId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mission" ADD CONSTRAINT "Mission_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mission" ADD CONSTRAINT "Mission_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mission" ADD CONSTRAINT "Mission_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mission" ADD CONSTRAINT "Mission_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_crewId_fkey" FOREIGN KEY ("crewId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionEvent" ADD CONSTRAINT "MissionEvent_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MissionEvent" ADD CONSTRAINT "MissionEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapacityUpdate" ADD CONSTRAINT "CapacityUpdate_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapacityUpdate" ADD CONSTRAINT "CapacityUpdate_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BedCount" ADD CONSTRAINT "BedCount_updateId_fkey" FOREIGN KEY ("updateId") REFERENCES "CapacityUpdate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BedCount" ADD CONSTRAINT "BedCount_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Advisory" ADD CONSTRAINT "Advisory_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Advisory" ADD CONSTRAINT "Advisory_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "Assignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "Handover"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Acknowledgment" ADD CONSTRAINT "Acknowledgment_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Acknowledgment" ADD CONSTRAINT "Acknowledgment_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEntry" ADD CONSTRAINT "AuditEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestReceipt" ADD CONSTRAINT "RequestReceipt_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Hospital" ADD CHECK (btrim(code) <> '' AND btrim(address) <> '' AND btrim(name) <> ''
  AND NOT ST_IsEmpty(point) AND ST_X(point) BETWEEN -180 AND 180 AND ST_Y(point) BETWEEN -90 AND 90);
ALTER TABLE "Department" ADD CHECK ("totalBeds" >= 0 AND btrim(name) <> '');
ALTER TABLE "BedCount" ADD CHECK ("freeBeds" BETWEEN 0 AND "totalBeds");
-- Provisional terminology. Busy is a separate admin advisory.
ALTER TABLE "CapacityUpdate" ADD CHECK (revision > 0 AND "emergencyStatus" IN ('NORMAL','LIMITED'));
ALTER TABLE "RoleGrant" ADD CHECK (
 ((role IN ('HOSPITAL_ADMIN','HOSPITAL_STAFF')) = ("hospitalId" IS NOT NULL))
 AND ((role IN ('CREW','DISPATCHER','SUPERVISOR')) = ("stationId" IS NOT NULL)));
CREATE UNIQUE INDEX active_role_scope ON "RoleGrant" ("userId",role,"hospitalId","stationId")
  NULLS NOT DISTINCT WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX active_vehicle ON "Mission" ("vehicleId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX active_advisory ON "Advisory" ("hospitalId") WHERE "clearedAt" IS NULL;
ALTER TABLE "Advisory" ADD CHECK (btrim(reason) <> '');
ALTER TABLE "Notification" ADD CHECK (
 num_nonnulls("recipientId","hospitalId") = 1
 AND ((kind IN ('PRE_ARRIVAL','MAJOR_INCIDENT','CAPACITY_REMINDER')) = ("hospitalId" IS NOT NULL))
 AND ((kind = 'PRE_ARRIVAL') = ("handoverId" IS NOT NULL)));
ALTER TABLE "Handover" ADD CHECK (
 (state = 'DRAFT' OR "sentAt" IS NOT NULL)
 AND (state IN ('DRAFT','SENT') OR "acknowledgedAt" IS NOT NULL)
 AND (CASE WHEN state='COMPLETED' THEN
   "arrivedAt" IS NOT NULL AND "completedAt" IS NOT NULL AND "confirmedById" IS NOT NULL
   AND "completedAt" >= "acknowledgedAt" AND "elapsedMs" IS NOT NULL AND "elapsedMs" >= 0
   AND "elapsedMs" = extract(epoch FROM ("completedAt"-"arrivedAt"))*1000
 ELSE num_nonnulls("completedAt","confirmedById","elapsedMs")=0 END));

CREATE FUNCTION check_hospital_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE facility uuid; member uuid; admin_only boolean := false;
BEGIN
 IF TG_TABLE_NAME='Acknowledgment' THEN
   SELECT "hospitalId" INTO facility FROM "Notification"
     WHERE id=NEW."notificationId" AND kind IN ('PRE_ARRIVAL','MAJOR_INCIDENT');
   member := NEW."staffId";
   IF facility IS NULL THEN RAISE EXCEPTION 'Invalid notice' USING ERRCODE='23514'; END IF;
 ELSE
   facility := NEW."hospitalId";
   IF facility IS NULL THEN RETURN NEW; END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM "Hospital" WHERE id=facility AND ownership='PUBLIC') THEN
   RAISE EXCEPTION 'Public facility required' USING ERRCODE='23514';
 END IF;
 IF TG_TABLE_NAME IN ('CapacityUpdate','Advisory') THEN
   member := NEW."authorId";
   admin_only := TG_TABLE_NAME='Advisory';
 ELSIF TG_TABLE_NAME='Handover' THEN
   IF TG_OP='UPDATE' AND OLD.state='COMPLETED' THEN RAISE EXCEPTION 'Receipt finalized' USING ERRCODE='23514'; END IF;
   IF NOT EXISTS(SELECT FROM "Mission" m JOIN "Assignment" a ON a."missionId"=m.id
     JOIN "RoleGrant" g ON g.id=a."crewId" AND g.role='CREW'
     WHERE m.id=NEW."missionId" AND m."destinationId"=facility AND a.id=NEW."senderId") THEN
     RAISE EXCEPTION 'Invalid mission or sender' USING ERRCODE='23514';
   END IF;
   IF NEW.state='COMPLETED' THEN
     IF TG_OP='INSERT' OR OLD.state <> 'ACKNOWLEDGED' OR OLD."arrivedAt" IS NULL
        OR NEW."arrivedAt" IS DISTINCT FROM OLD."arrivedAt"
        OR NEW."acknowledgedAt" IS DISTINCT FROM OLD."acknowledgedAt" THEN
       RAISE EXCEPTION 'Prior acknowledgment and arrival required' USING ERRCODE='23514';
     END IF;
   END IF;
   IF NEW.state IN ('ACKNOWLEDGED','COMPLETED') AND NOT EXISTS (
     SELECT FROM "Notification" n JOIN "Acknowledgment" a ON a."notificationId"=n.id
     WHERE n."handoverId"=NEW.id AND n.kind='PRE_ARRIVAL' AND n."hospitalId"=facility
   ) THEN RAISE EXCEPTION 'Explicit staff acknowledgment required' USING ERRCODE='23514'; END IF;
   member := NEW."confirmedById";
 ELSIF TG_TABLE_NAME='Notification' THEN
   IF NEW.kind='PRE_ARRIVAL' AND NOT EXISTS(
     SELECT FROM "Handover" h JOIN "Mission" m ON h."missionId"=m.id
     WHERE h.id=NEW."handoverId" AND h."hospitalId"=facility
     AND (NEW."missionId" IS NULL OR m.id=NEW."missionId")
     AND (NEW."incidentId" IS NULL OR m."incidentId"=NEW."incidentId")) THEN
     RAISE EXCEPTION 'Wrong notification target' USING ERRCODE='23514';
   END IF;
 END IF;
 IF member IS NOT NULL AND NOT EXISTS(
   SELECT FROM "RoleGrant" g JOIN "User" u ON u.id=g."userId"
   WHERE g.id=member AND g."hospitalId"=facility AND g."grantedAt"<=CURRENT_TIMESTAMP(3) AND g."endedAt" IS NULL AND u."disabledAt" IS NULL
   AND (g.role='HOSPITAL_ADMIN' OR (NOT admin_only AND g.role='HOSPITAL_STAFF'))) THEN
   RAISE EXCEPTION 'Inactive or unrelated membership' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER hospital_scope BEFORE INSERT OR UPDATE ON "RoleGrant" FOR EACH ROW EXECUTE FUNCTION check_hospital_write();
CREATE TRIGGER hospital_scope BEFORE INSERT OR UPDATE ON "CapacityUpdate" FOR EACH ROW EXECUTE FUNCTION check_hospital_write();
CREATE TRIGGER hospital_scope BEFORE INSERT OR UPDATE ON "Advisory" FOR EACH ROW EXECUTE FUNCTION check_hospital_write();
CREATE TRIGGER hospital_scope BEFORE INSERT OR UPDATE ON "Handover" FOR EACH ROW EXECUTE FUNCTION check_hospital_write();
CREATE TRIGGER hospital_scope BEFORE INSERT OR UPDATE ON "Acknowledgment" FOR EACH ROW EXECUTE FUNCTION check_hospital_write();
CREATE TRIGGER hospital_scope BEFORE INSERT OR UPDATE ON "Notification" FOR EACH ROW EXECUTE FUNCTION check_hospital_write();

CREATE FUNCTION check_bed_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM "CapacityUpdate" c JOIN "Department" d ON c."hospitalId"=d."hospitalId"
  WHERE c.xmin = pg_current_xact_id()::xid AND c.id=NEW."updateId" AND d.id=NEW."departmentId" AND d."retiredAt" IS NULL AND d."totalBeds"=NEW."totalBeds") THEN
   RAISE EXCEPTION 'Invalid department or total' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER bed_scope BEFORE INSERT ON "BedCount" FOR EACH ROW EXECUTE FUNCTION check_bed_snapshot();

CREATE FUNCTION check_complete_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM "BedCount" WHERE "updateId"=NEW.id) OR EXISTS(
  SELECT FROM "Department" d WHERE d."hospitalId"=NEW."hospitalId" AND d."retiredAt" IS NULL
  AND NOT EXISTS(SELECT FROM "BedCount" b WHERE b."updateId"=NEW.id AND b."departmentId"=d.id)) THEN
  RAISE EXCEPTION 'Incomplete capacity' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER full_capacity AFTER INSERT ON "CapacityUpdate"
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_complete_capacity();

CREATE FUNCTION reject_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "CapacityUpdate" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "BedCount" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "AuditEntry" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "Acknowledgment" FOR EACH ROW EXECUTE FUNCTION reject_history_change();

ALTER TABLE "Handover" ADD CONSTRAINT receipt_times CHECK (
 ("acknowledgedAt" IS NULL OR "acknowledgedAt">="sentAt") AND
 ((state IN ('ACKNOWLEDGED','COMPLETED')) = ("acknowledgedAt" IS NOT NULL)));
CREATE TRIGGER immutable_notice BEFORE UPDATE OR DELETE ON "Notification"
 FOR EACH ROW EXECUTE FUNCTION reject_history_change();
COMMIT;
