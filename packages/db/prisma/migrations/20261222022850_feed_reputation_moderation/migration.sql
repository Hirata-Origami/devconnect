-- CreateEnum
CREATE TYPE "app"."ReportSource" AS ENUM ('PERSON', 'AI');

-- CreateEnum
CREATE TYPE "app"."TargetType" AS ENUM ('PROFILE', 'PROJECT', 'PAGE', 'POST', 'COMMENT', 'REVIEW', 'MESSAGE');

-- CreateEnum
CREATE TYPE "app"."ReportStatus" AS ENUM ('OPEN', 'ACTIONED', 'DISMISSED');

-- AlterTable
ALTER TABLE "app"."Profile" ADD COLUMN     "emailDigest" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "app"."Post" (
    "id" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "pageId" UUID,
    "projectId" UUID,
    "body" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Comment" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Cheer" (
    "postId" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cheer_pkey" PRIMARY KEY ("postId","profileId")
);

-- CreateTable
CREATE TABLE "app"."Endorsement" (
    "fromId" UUID NOT NULL,
    "toId" UUID NOT NULL,
    "skill" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Endorsement_pkey" PRIMARY KEY ("fromId","toId","skill")
);

-- CreateTable
CREATE TABLE "app"."Review" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "fromId" UUID NOT NULL,
    "toId" UUID NOT NULL,
    "wouldBuildAgain" BOOLEAN NOT NULL,
    "body" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Report" (
    "id" UUID NOT NULL,
    "source" "app"."ReportSource" NOT NULL,
    "reporterId" UUID,
    "targetType" "app"."TargetType" NOT NULL,
    "targetId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "detail" TEXT,
    "snapshot" TEXT NOT NULL,
    "status" "app"."ReportStatus" NOT NULL DEFAULT 'OPEN',
    "openKey" TEXT,
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."AuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "targetType" "app"."TargetType",
    "targetId" UUID,
    "subjectId" UUID,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."PushSubscription" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Post_createdAt_idx" ON "app"."Post"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "Post_authorId_createdAt_idx" ON "app"."Post"("authorId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Post_pageId_createdAt_idx" ON "app"."Post"("pageId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Post_projectId_createdAt_idx" ON "app"."Post"("projectId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Comment_postId_createdAt_idx" ON "app"."Comment"("postId", "createdAt");

-- CreateIndex
CREATE INDEX "Comment_authorId_idx" ON "app"."Comment"("authorId");

-- CreateIndex
CREATE INDEX "Cheer_profileId_idx" ON "app"."Cheer"("profileId");

-- CreateIndex
CREATE INDEX "Endorsement_toId_skill_idx" ON "app"."Endorsement"("toId", "skill");

-- CreateIndex
CREATE INDEX "Review_toId_idx" ON "app"."Review"("toId");

-- CreateIndex
CREATE INDEX "Review_fromId_idx" ON "app"."Review"("fromId");

-- CreateIndex
CREATE UNIQUE INDEX "Review_projectId_fromId_toId_key" ON "app"."Review"("projectId", "fromId", "toId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_openKey_key" ON "app"."Report"("openKey");

-- CreateIndex
CREATE INDEX "Report_status_createdAt_idx" ON "app"."Report"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Report_targetType_targetId_idx" ON "app"."Report"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "Report_subjectId_idx" ON "app"."Report"("subjectId");

-- CreateIndex
CREATE INDEX "Report_reporterId_idx" ON "app"."Report"("reporterId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "app"."AuditLog"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_subjectId_idx" ON "app"."AuditLog"("subjectId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "app"."AuditLog"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "app"."PushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "PushSubscription_profileId_idx" ON "app"."PushSubscription"("profileId");

-- AddForeignKey
ALTER TABLE "app"."Post" ADD CONSTRAINT "Post_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Post" ADD CONSTRAINT "Post_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "app"."Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Post" ADD CONSTRAINT "Post_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Comment" ADD CONSTRAINT "Comment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "app"."Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Comment" ADD CONSTRAINT "Comment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Cheer" ADD CONSTRAINT "Cheer_postId_fkey" FOREIGN KEY ("postId") REFERENCES "app"."Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Cheer" ADD CONSTRAINT "Cheer_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Endorsement" ADD CONSTRAINT "Endorsement_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Endorsement" ADD CONSTRAINT "Endorsement_toId_fkey" FOREIGN KEY ("toId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Review" ADD CONSTRAINT "Review_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Review" ADD CONSTRAINT "Review_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Review" ADD CONSTRAINT "Review_toId_fkey" FOREIGN KEY ("toId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Report" ADD CONSTRAINT "Report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "app"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Report" ADD CONSTRAINT "Report_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Report" ADD CONSTRAINT "Report_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "app"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "app"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."AuditLog" ADD CONSTRAINT "AuditLog_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "app"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."PushSubscription" ADD CONSTRAINT "PushSubscription_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Deny-all backstop, as in the earlier migrations.
ALTER TABLE "app"."Post" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Cheer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Endorsement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Review" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Report" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."PushSubscription" ENABLE ROW LEVEL SECURITY;
