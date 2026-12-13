-- CreateEnum
CREATE TYPE "AwarenessCategory" AS ENUM ('EMERGENCY_GUIDE', 'FIRST_AID', 'APP_GUIDE', 'SAFETY_TIPS');

-- CreateTable
CREATE TABLE "awareness_articles" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "content" TEXT NOT NULL,
    "category" "AwarenessCategory" NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "source" TEXT,
    "isApproved" BOOLEAN NOT NULL DEFAULT false,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "awareness_articles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "awareness_articles_category_isPublished_isApproved_idx" ON "awareness_articles"("category", "isPublished", "isApproved");

-- CreateIndex
CREATE INDEX "awareness_articles_language_idx" ON "awareness_articles"("language");
