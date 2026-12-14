BEGIN;
-- CreateEnum
CREATE TYPE "EvaluationStatus" AS ENUM ('RECOMMENDED', 'INCOMPLETE', 'FAILED');

-- CreateTable
CREATE TABLE "RuleSet" (
    "id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "reviewRef" TEXT,
    "approvedAt" TIMESTAMPTZ(3),
    "activatedAt" TIMESTAMPTZ(3),
    "retiredAt" TIMESTAMPTZ(3),

    CONSTRAINT "RuleSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" UUID NOT NULL,
    "setId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "answerSchema" JSONB NOT NULL,
    "ordinal" INTEGER NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TriageRule" (
    "id" UUID NOT NULL,
    "setId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "precedence" INTEGER NOT NULL,
    "predicate" JSONB NOT NULL,
    "severity" "Severity" NOT NULL,
    "services" "Service"[],
    "reason" TEXT NOT NULL,

    CONSTRAINT "TriageRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "status" "EvaluationStatus" NOT NULL,
    "authorId" UUID NOT NULL,
    "id" UUID NOT NULL,
    "incidentId" UUID NOT NULL,
    "setId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Answer" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "value" BYTEA NOT NULL,

    CONSTRAINT "Answer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TriageRecommendation" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "ruleId" UUID,
    "severity" "Severity" NOT NULL,
    "services" "Service"[],
    "matchedCodes" TEXT[],
    "reason" TEXT NOT NULL,
    "evaluatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modelVersion" TEXT,
    "modelSeverity" "Severity",

    CONSTRAINT "TriageRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TriageDecision" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "previous" "Severity",
    "final" "Severity" NOT NULL,
    "reasonCode" TEXT,
    "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revision" INTEGER NOT NULL,
    "auditId" UUID NOT NULL,

    CONSTRAINT "TriageDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RuleSet_version_key" ON "RuleSet"("version");

-- CreateIndex
CREATE UNIQUE INDEX "Question_setId_code_key" ON "Question"("setId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Question_setId_ordinal_key" ON "Question"("setId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "TriageRule_setId_code_key" ON "TriageRule"("setId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "TriageRule_setId_precedence_key" ON "TriageRule"("setId", "precedence");

-- CreateIndex
CREATE INDEX "Assessment_authorId_idx" ON "Assessment"("authorId");

-- CreateIndex
CREATE INDEX "Assessment_setId_idx" ON "Assessment"("setId");

-- CreateIndex
CREATE UNIQUE INDEX "Assessment_incidentId_revision_key" ON "Assessment"("incidentId", "revision");

-- CreateIndex
CREATE INDEX "Answer_questionId_idx" ON "Answer"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "Answer_assessmentId_questionId_key" ON "Answer"("assessmentId", "questionId");

-- CreateIndex
CREATE UNIQUE INDEX "TriageRecommendation_assessmentId_key" ON "TriageRecommendation"("assessmentId");

-- CreateIndex
CREATE INDEX "TriageRecommendation_ruleId_idx" ON "TriageRecommendation"("ruleId");

-- CreateIndex
CREATE UNIQUE INDEX "TriageDecision_auditId_key" ON "TriageDecision"("auditId");

-- CreateIndex
CREATE INDEX "TriageDecision_actorId_idx" ON "TriageDecision"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "TriageDecision_assessmentId_revision_key" ON "TriageDecision"("assessmentId", "revision");

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_setId_fkey" FOREIGN KEY ("setId") REFERENCES "RuleSet"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TriageRule" ADD CONSTRAINT "TriageRule_setId_fkey" FOREIGN KEY ("setId") REFERENCES "RuleSet"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_setId_fkey" FOREIGN KEY ("setId") REFERENCES "RuleSet"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TriageRecommendation" ADD CONSTRAINT "TriageRecommendation_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TriageRecommendation" ADD CONSTRAINT "TriageRecommendation_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "TriageRule"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TriageDecision" ADD CONSTRAINT "TriageDecision_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TriageDecision" ADD CONSTRAINT "TriageDecision_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "RoleGrant"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TriageDecision" ADD CONSTRAINT "TriageDecision_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "AuditEntry"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "TriageDecision" ADD CHECK ("previous" IS NOT NULL AND ("previous" = "final" OR NULLIF(btrim("reasonCode"), '') IS NOT NULL));
ALTER TABLE "Assessment" ADD CHECK (revision > 0);
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "RuleSet" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "Question" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "TriageRule" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "Assessment" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "Answer" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "TriageRecommendation" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON "TriageDecision" FOR EACH ROW EXECUTE FUNCTION reject_history_change();
COMMIT;
