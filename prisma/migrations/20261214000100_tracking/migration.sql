BEGIN;
-- CreateEnum
CREATE TYPE "RouteLeg" AS ENUM ('SCENE', 'HOSPITAL');

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "currentPositionId" UUID,
ADD COLUMN     "trackingVersion" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN     "isTrackingSource" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Position" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "sequence" BIGINT NOT NULL,
    "point" geometry(Point,4326) NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "speedMps" DOUBLE PRECISION,
    "accuracyM" DOUBLE PRECISION,
    "source" TEXT NOT NULL,

    CONSTRAINT "Position_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteEstimate" (
    "id" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "missionVersion" INTEGER NOT NULL,
    "targetRevision" TEXT NOT NULL,
    "leg" "RouteLeg" NOT NULL,
    "sourcePositionId" UUID,
    "origin" geometry(Point,4326) NOT NULL,
    "target" geometry(Point,4326) NOT NULL,
    "provider" TEXT NOT NULL,
    "polyline" JSONB,
    "distanceM" INTEGER,
    "durationS" INTEGER,
    "etaAt" TIMESTAMPTZ(3),
    "degraded" BOOLEAN NOT NULL DEFAULT false,
    "calculatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RouteEstimate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Position_assignmentId_capturedAt_id_idx" ON "Position"("assignmentId", "capturedAt", "id");

-- CreateIndex
CREATE INDEX "Position_receivedAt_idx" ON "Position"("receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Position_assignmentId_sequence_key" ON "Position"("assignmentId", "sequence");

-- CreateIndex
CREATE INDEX "RouteEstimate_sourcePositionId_idx" ON "RouteEstimate"("sourcePositionId");

-- CreateIndex
CREATE UNIQUE INDEX "RouteEstimate_missionId_leg_key" ON "RouteEstimate"("missionId", "leg");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_currentPositionId_key" ON "Vehicle"("currentPositionId");

-- CreateIndex
CREATE INDEX "Assignment_missionId_startedAt_idx" ON "Assignment"("missionId", "startedAt");

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_currentPositionId_fkey" FOREIGN KEY ("currentPositionId") REFERENCES "Position"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "RouteEstimate" ADD CONSTRAINT "RouteEstimate_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "RouteEstimate" ADD CONSTRAINT "RouteEstimate_sourcePositionId_fkey" FOREIGN KEY ("sourcePositionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "Vehicle" ADD CHECK (num_nonnulls("currentPoint","observedAt","currentPositionId") IN (0,3));
ALTER TABLE "Position" ADD CHECK (sequence >= 0 AND source IN ('PHONE','SIMULATOR')
 AND NOT ST_IsEmpty(point) AND ST_X(point) BETWEEN -180 AND 180 AND ST_Y(point) BETWEEN -90 AND 90
 AND "accuracyM" BETWEEN 0 AND 100000 AND "speedMps" BETWEEN 0 AND 150);
ALTER TABLE "RouteEstimate" ADD CHECK ("distanceM" >= 0 AND "durationS" >= 0);
CREATE UNIQUE INDEX tracking_source ON "Assignment" ("missionId") WHERE "endedAt" IS NULL AND "isTrackingSource";

-- Clear only this mission's projection, including updates originating outside TRK.
CREATE FUNCTION tracking_invalidate(mid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Vehicle" v SET "currentPoint"=NULL,"observedAt"=NULL,"currentPositionId"=NULL,"trackingVersion"="trackingVersion"+1
  FROM "Position" p JOIN "Assignment" a ON a.id=p."assignmentId"
  WHERE v."currentPositionId"=p.id AND a."missionId"=mid;
  DELETE FROM "RouteEstimate" WHERE "missionId"=mid;
END $$;

CREATE FUNCTION tracking_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mid uuid;
BEGIN
  IF TG_TABLE_NAME='Incident' THEN
    IF NEW."closedAt" IS NOT NULL OR NEW.state IN ('CLOSED','CANCELLED') THEN
      FOR mid IN SELECT id FROM "Mission" WHERE "incidentId"=NEW.id LOOP
        PERFORM tracking_invalidate(mid);
      END LOOP;
    END IF;
  ELSIF TG_TABLE_NAME='Mission' THEN
    IF NEW."endedAt" IS NOT NULL OR NEW.state IN ('COMPLETED','CANCELLED','BREAKDOWN','HANDOVER_DONE')
       OR (TG_OP='UPDATE' AND NEW."vehicleId" IS DISTINCT FROM OLD."vehicleId") THEN
      PERFORM tracking_invalidate(NEW.id);
    END IF;
  ELSIF TG_TABLE_NAME='Assignment' THEN
    IF TG_OP='UPDATE' AND OLD."isTrackingSource" AND (NEW."endedAt" IS NOT NULL OR NOT NEW."isTrackingSource"
       OR NEW."crewId"<>OLD."crewId" OR NEW."missionId"<>OLD."missionId") THEN
      PERFORM tracking_invalidate(OLD."missionId");
    END IF;
  END IF;
  PERFORM pg_notify('riq_tracking','refresh');
  RETURN NEW;
END $$;
CREATE TRIGGER tracking_incident AFTER UPDATE OF state,"closedAt","dispatcherId","requesterId",point ON "Incident" FOR EACH ROW EXECUTE FUNCTION tracking_change();
CREATE TRIGGER tracking_mission AFTER INSERT OR UPDATE ON "Mission" FOR EACH ROW EXECUTE FUNCTION tracking_change();
CREATE TRIGGER tracking_assignment AFTER INSERT OR UPDATE ON "Assignment" FOR EACH ROW EXECUTE FUNCTION tracking_change();
CREATE TRIGGER tracking_role AFTER UPDATE OF "endedAt" ON "RoleGrant" FOR EACH ROW EXECUTE FUNCTION tracking_change();
CREATE TRIGGER tracking_session AFTER UPDATE OF "revokedAt" ON "Session" FOR EACH ROW EXECUTE FUNCTION tracking_change();
COMMIT;
