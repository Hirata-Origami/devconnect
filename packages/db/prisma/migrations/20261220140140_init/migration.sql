-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "app";

-- CreateEnum
CREATE TYPE "app"."AgeBand" AS ENUM ('TEEN', 'ADULT');

-- CreateEnum
CREATE TYPE "app"."Availability" AS ENUM ('LOOKING', 'OPEN', 'BUSY');

-- CreateTable
CREATE TABLE "app"."Profile" (
    "id" UUID NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "headline" TEXT,
    "bio" TEXT,
    "location" TEXT,
    "timezone" TEXT,
    "avatarUrl" TEXT,
    "websiteUrl" TEXT,
    "roles" TEXT[],
    "availability" "app"."Availability" NOT NULL DEFAULT 'OPEN',
    "hoursPerWeek" INTEGER,
    "followOnly" BOOLEAN NOT NULL DEFAULT false,
    "birthDate" DATE NOT NULL,
    "ageBand" "app"."AgeBand" NOT NULL,
    "onboardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Profile_handle_key" ON "app"."Profile"("handle");

-- CreateIndex
CREATE INDEX "Profile_ageBand_birthDate_idx" ON "app"."Profile"("ageBand", "birthDate");

-- ---------------------------------------------------------------------------
-- Hand-written below: things Prisma does not model.
-- ---------------------------------------------------------------------------

-- Handle format: lowercase letters, digits and single hyphens, 3-30 chars.
ALTER TABLE "app"."Profile"
  ADD CONSTRAINT "Profile_handle_format"
  CHECK ("handle" ~ '^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,29}$');

-- The app schema is server-only: browser roles get nothing, and RLS with no
-- policies denies everything as a backstop if it is ever exposed by mistake.
REVOKE ALL ON SCHEMA "app" FROM anon, authenticated;
ALTER TABLE "app"."Profile" ENABLE ROW LEVEL SECURITY;

-- Prisma keeps its migration history in this schema too; lock it down the same way.
DO $$
BEGIN
  IF to_regclass('"app"."_prisma_migrations"') IS NOT NULL THEN
    ALTER TABLE "app"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
  END IF;
END
$$;

-- Deleting the auth user (account deletion, or an under-13 sign-up) removes the profile.
CREATE OR REPLACE FUNCTION "app".handle_auth_user_deleted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM "app"."Profile" WHERE "id" = OLD.id;
  RETURN OLD;
END;
$$;

-- auth.users exists on Supabase but not in Prisma's temporary shadow database.
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    CREATE TRIGGER on_auth_user_deleted
      AFTER DELETE ON auth.users
      FOR EACH ROW EXECUTE FUNCTION "app".handle_auth_user_deleted();
  END IF;
END
$$;
