-- CreateEnum
CREATE TYPE "app"."PlatformRole" AS ENUM ('MEMBER', 'MODERATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "app"."AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'BANNED');

-- CreateEnum
CREATE TYPE "app"."ProjectStage" AS ENUM ('IDEA', 'PROTOTYPE', 'BUILDING', 'LAUNCHED');

-- CreateEnum
CREATE TYPE "app"."Compensation" AS ENUM ('UNPAID', 'PAID', 'REVENUE_SHARE', 'EQUITY');

-- CreateEnum
CREATE TYPE "app"."WorkMode" AS ENUM ('REMOTE', 'HYBRID', 'LOCAL');

-- CreateEnum
CREATE TYPE "app"."ProjectStatus" AS ENUM ('ACTIVE', 'SHIPPED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "app"."MemberRole" AS ENUM ('OWNER', 'MAINTAINER', 'MEMBER');

-- CreateEnum
CREATE TYPE "app"."SeatRequestKind" AS ENUM ('APPLICATION', 'INVITE');

-- CreateEnum
CREATE TYPE "app"."SeatRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "app"."TaskStatus" AS ENUM ('TODO', 'DOING', 'DONE');

-- AlterTable
ALTER TABLE "app"."Profile" ADD COLUMN     "accountStatus" "app"."AccountStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "platformRole" "app"."PlatformRole" NOT NULL DEFAULT 'MEMBER',
ADD COLUMN     "suspendedUntil" TIMESTAMP(3),
ADD COLUMN     "tags" TEXT[];

-- CreateTable
CREATE TABLE "app"."Project" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "pitch" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "stack" TEXT[],
    "stage" "app"."ProjectStage" NOT NULL,
    "compensation" "app"."Compensation" NOT NULL,
    "workMode" "app"."WorkMode" NOT NULL,
    "location" TEXT,
    "timezone" TEXT,
    "hoursPerWeek" INTEGER,
    "repoUrl" TEXT,
    "status" "app"."ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "hiddenAt" TIMESTAMP(3),
    "shippedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Seat" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "skills" TEXT[],
    "detail" TEXT,
    "memberId" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Seat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ProjectMember" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "role" "app"."MemberRole" NOT NULL DEFAULT 'MEMBER',
    "title" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."SeatRequest" (
    "id" UUID NOT NULL,
    "kind" "app"."SeatRequestKind" NOT NULL,
    "status" "app"."SeatRequestStatus" NOT NULL DEFAULT 'PENDING',
    "projectId" UUID NOT NULL,
    "seatId" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "message" TEXT,
    "pendingKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "SeatRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Task" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "status" "app"."TaskStatus" NOT NULL DEFAULT 'TODO',
    "assigneeId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Notification" (
    "id" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "actorId" UUID,
    "type" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "emailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Project_slug_key" ON "app"."Project"("slug");

-- CreateIndex
CREATE INDEX "Project_status_createdAt_idx" ON "app"."Project"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Project_ownerId_idx" ON "app"."Project"("ownerId");

-- CreateIndex
CREATE INDEX "Project_stack_idx" ON "app"."Project" USING GIN ("stack");

-- CreateIndex
CREATE UNIQUE INDEX "Seat_memberId_key" ON "app"."Seat"("memberId");

-- CreateIndex
CREATE INDEX "Seat_projectId_idx" ON "app"."Seat"("projectId");

-- CreateIndex
CREATE INDEX "Seat_role_idx" ON "app"."Seat"("role");

-- CreateIndex
CREATE INDEX "ProjectMember_profileId_idx" ON "app"."ProjectMember"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMember_projectId_profileId_key" ON "app"."ProjectMember"("projectId", "profileId");

-- CreateIndex
CREATE UNIQUE INDEX "SeatRequest_pendingKey_key" ON "app"."SeatRequest"("pendingKey");

-- CreateIndex
CREATE INDEX "SeatRequest_projectId_status_idx" ON "app"."SeatRequest"("projectId", "status");

-- CreateIndex
CREATE INDEX "SeatRequest_profileId_status_idx" ON "app"."SeatRequest"("profileId", "status");

-- CreateIndex
CREATE INDEX "Task_projectId_status_idx" ON "app"."Task"("projectId", "status");

-- CreateIndex
CREATE INDEX "Notification_recipientId_createdAt_idx" ON "app"."Notification"("recipientId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Notification_emailedAt_createdAt_idx" ON "app"."Notification"("emailedAt", "createdAt");

-- CreateIndex
CREATE INDEX "RateLimit_expiresAt_idx" ON "app"."RateLimit"("expiresAt");

-- AddForeignKey
ALTER TABLE "app"."Project" ADD CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Seat" ADD CONSTRAINT "Seat_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Seat" ADD CONSTRAINT "Seat_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "app"."ProjectMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ProjectMember" ADD CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ProjectMember" ADD CONSTRAINT "ProjectMember_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."SeatRequest" ADD CONSTRAINT "SeatRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."SeatRequest" ADD CONSTRAINT "SeatRequest_seatId_fkey" FOREIGN KEY ("seatId") REFERENCES "app"."Seat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."SeatRequest" ADD CONSTRAINT "SeatRequest_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."SeatRequest" ADD CONSTRAINT "SeatRequest_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Task" ADD CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "app"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Deny-all backstop, as in the earlier migrations.
ALTER TABLE "app"."Project" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Seat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ProjectMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."SeatRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Task" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."RateLimit" ENABLE ROW LEVEL SECURITY;
