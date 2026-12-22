-- CreateEnum
CREATE TYPE "app"."ConnectionStatus" AS ENUM ('PENDING', 'ACCEPTED');

-- CreateEnum
CREATE TYPE "app"."ConversationKind" AS ENUM ('DIRECT', 'GROUP', 'PROJECT');

-- CreateTable
CREATE TABLE "app"."Connection" (
    "lowId" UUID NOT NULL,
    "highId" UUID NOT NULL,
    "requestedById" UUID NOT NULL,
    "status" "app"."ConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),

    CONSTRAINT "Connection_pkey" PRIMARY KEY ("lowId","highId")
);

-- CreateTable
CREATE TABLE "app"."ProfileFollow" (
    "followerId" UUID NOT NULL,
    "followedId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileFollow_pkey" PRIMARY KEY ("followerId","followedId")
);

-- CreateTable
CREATE TABLE "app"."Block" (
    "blockerId" UUID NOT NULL,
    "blockedId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Block_pkey" PRIMARY KEY ("blockerId","blockedId")
);

-- CreateTable
CREATE TABLE "app"."Page" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "websiteUrl" TEXT,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."PageFollow" (
    "followerId" UUID NOT NULL,
    "pageId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageFollow_pkey" PRIMARY KEY ("followerId","pageId")
);

-- CreateTable
CREATE TABLE "app"."Conversation" (
    "id" UUID NOT NULL,
    "kind" "app"."ConversationKind" NOT NULL,
    "title" TEXT,
    "directKey" TEXT,
    "projectId" UUID,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ConversationMember" (
    "conversationId" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "ConversationMember_pkey" PRIMARY KEY ("conversationId","profileId")
);

-- CreateTable
CREATE TABLE "app"."Message" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Connection_highId_status_idx" ON "app"."Connection"("highId", "status");

-- CreateIndex
CREATE INDEX "ProfileFollow_followedId_idx" ON "app"."ProfileFollow"("followedId");

-- CreateIndex
CREATE INDEX "Block_blockedId_idx" ON "app"."Block"("blockedId");

-- CreateIndex
CREATE UNIQUE INDEX "Page_slug_key" ON "app"."Page"("slug");

-- CreateIndex
CREATE INDEX "Page_ownerId_idx" ON "app"."Page"("ownerId");

-- CreateIndex
CREATE INDEX "PageFollow_pageId_idx" ON "app"."PageFollow"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_directKey_key" ON "app"."Conversation"("directKey");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_projectId_key" ON "app"."Conversation"("projectId");

-- CreateIndex
CREATE INDEX "ConversationMember_profileId_leftAt_idx" ON "app"."ConversationMember"("profileId", "leftAt");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "app"."Message"("conversationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "app"."Connection" ADD CONSTRAINT "Connection_lowId_fkey" FOREIGN KEY ("lowId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Connection" ADD CONSTRAINT "Connection_highId_fkey" FOREIGN KEY ("highId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Connection" ADD CONSTRAINT "Connection_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ProfileFollow" ADD CONSTRAINT "ProfileFollow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ProfileFollow" ADD CONSTRAINT "ProfileFollow_followedId_fkey" FOREIGN KEY ("followedId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Block" ADD CONSTRAINT "Block_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Block" ADD CONSTRAINT "Block_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Page" ADD CONSTRAINT "Page_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."PageFollow" ADD CONSTRAINT "PageFollow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."PageFollow" ADD CONSTRAINT "PageFollow_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "app"."Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Conversation" ADD CONSTRAINT "Conversation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "app"."Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ConversationMember" ADD CONSTRAINT "ConversationMember_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "app"."Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."ConversationMember" ADD CONSTRAINT "ConversationMember_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "app"."Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "app"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Deny-all backstop, as in the earlier migrations.
ALTER TABLE "app"."Connection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ProfileFollow" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Block" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Page" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."PageFollow" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Conversation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."ConversationMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."Message" ENABLE ROW LEVEL SECURITY;

-- Who may listen to a Realtime channel. The browser role has no access to "app", so the
-- check runs as a SECURITY DEFINER function in a schema that role can use.
-- plpgsql, not sql: auth.uid() doesn't exist in Prisma's shadow database.
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.can_use_topic(topic text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN false; END IF;
  IF topic = 'user:' || uid::text THEN RETURN true; END IF;
  IF topic LIKE 'conversation:%' THEN
    RETURN EXISTS (
      SELECT 1 FROM app."ConversationMember" m
      WHERE m."conversationId"::text = substr(topic, 14)
        AND m."profileId" = uid AND m."leftAt" IS NULL
    );
  END IF;
  RETURN false;
END $$;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_use_topic(text) FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_use_topic(text) TO authenticated;

DO $$
BEGIN
  IF to_regclass('realtime.messages') IS NOT NULL THEN
    CREATE POLICY devconnect_listen ON realtime.messages FOR SELECT TO authenticated
      USING (extension = 'broadcast' AND private.can_use_topic(realtime.topic()));
    -- Members may send typing signals to each other. They carry no content we store or show.
    CREATE POLICY devconnect_typing ON realtime.messages FOR INSERT TO authenticated
      WITH CHECK (extension = 'broadcast' AND realtime.topic() LIKE 'conversation:%'
        AND private.can_use_topic(realtime.topic()));
  END IF;
END $$;
