-- Drop global unique constraint on project name so different users can use the same project name
DROP INDEX IF EXISTS "projects_name_key";

-- Add ownerName column to projects and preserve existing display names
ALTER TABLE "projects" ADD COLUMN "ownerName" TEXT NOT NULL DEFAULT '';
UPDATE "projects" SET "ownerName" = "ownerId" WHERE "ownerName" = '';

-- Enforce per-user unique project names and index ownerId
CREATE UNIQUE INDEX "projects_ownerId_name_key" ON "projects"("ownerId", "name");
CREATE INDEX "projects_ownerId_idx" ON "projects"("ownerId");

-- Scope activity logs per user
ALTER TABLE "activity_logs" ADD COLUMN "ownerId" TEXT;
CREATE INDEX "activity_logs_ownerId_idx" ON "activity_logs"("ownerId");
