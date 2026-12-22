-- AlterTable
ALTER TABLE "app"."Project" ADD COLUMN     "hadMinor" BOOLEAN NOT NULL DEFAULT false;

-- Mark projects that already have, or had, someone under 18 on the team.
UPDATE "app"."Project" p SET "hadMinor" = true
WHERE EXISTS (
  SELECT 1 FROM "app"."ProjectMember" m JOIN "app"."Profile" x ON x.id = m."profileId"
  WHERE m."projectId" = p.id AND x."birthDate" + interval '18 years' > m."joinedAt"
);
