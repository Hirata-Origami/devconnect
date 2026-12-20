-- CreateEnum
CREATE TYPE "app"."AnalysisStatus" AS ENUM ('IDLE', 'QUEUED', 'RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "app"."SkillKind" AS ENUM ('LANGUAGE', 'FRAMEWORK', 'TOOL');

-- CreateEnum
CREATE TYPE "app"."SkillBand" AS ENUM ('LEARNING', 'WORKING', 'STRONG', 'DEEP');

-- CreateTable
CREATE TABLE "app"."GitHubConnection" (
    "profileId" UUID NOT NULL,
    "githubUserId" BIGINT NOT NULL,
    "login" TEXT NOT NULL,
    "installationId" BIGINT,
    "installedAt" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "analysisStatus" "app"."AnalysisStatus" NOT NULL DEFAULT 'IDLE',
    "analysisError" TEXT,
    "analyzedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GitHubConnection_pkey" PRIMARY KEY ("profileId")
);

-- CreateTable
CREATE TABLE "app"."GitHubRepo" (
    "id" BIGINT NOT NULL,
    "profileId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "private" BOOLEAN NOT NULL,
    "fork" BOOLEAN NOT NULL,
    "archived" BOOLEAN NOT NULL,
    "description" TEXT,
    "topics" TEXT[],
    "primaryLanguage" TEXT,
    "languages" JSONB NOT NULL,
    "stars" INTEGER NOT NULL,
    "pushedAt" TIMESTAMP(3),
    "defaultBranch" TEXT NOT NULL,
    "userCommits" INTEGER NOT NULL,
    "totalCommits" INTEGER NOT NULL,
    "dependencies" TEXT[],
    "analyzedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GitHubRepo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."Skill" (
    "profileId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "app"."SkillKind" NOT NULL,
    "band" "app"."SkillBand" NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "evidence" JSONB NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'github',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("profileId","name")
);

-- CreateTable
CREATE TABLE "app"."WebhookDelivery" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GitHubConnection_githubUserId_key" ON "app"."GitHubConnection"("githubUserId");

-- CreateIndex
CREATE UNIQUE INDEX "GitHubConnection_installationId_key" ON "app"."GitHubConnection"("installationId");

-- CreateIndex
CREATE INDEX "GitHubRepo_profileId_idx" ON "app"."GitHubRepo"("profileId");

-- CreateIndex
CREATE INDEX "Skill_name_band_idx" ON "app"."Skill"("name", "band");

-- AddForeignKey
ALTER TABLE "app"."GitHubConnection" ADD CONSTRAINT "GitHubConnection_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."GitHubRepo" ADD CONSTRAINT "GitHubRepo_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Skill" ADD CONSTRAINT "Skill_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Deny-all backstop: the app reaches these tables only through the server's direct
-- connection. Nothing is exposed to the Data API (see the init migration).
ALTER TABLE "app"."GitHubConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."GitHubRepo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Skill" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."WebhookDelivery" ENABLE ROW LEVEL SECURITY;
