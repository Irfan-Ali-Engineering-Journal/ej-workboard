-- AlterEnum
ALTER TYPE "ActivityAction" ADD VALUE 'PROJECT_CREATED';
ALTER TYPE "ActivityAction" ADD VALUE 'PROJECT_UPDATED';
ALTER TYPE "ActivityAction" ADD VALUE 'PROJECT_ARCHIVED';
ALTER TYPE "ActivityAction" ADD VALUE 'PROJECT_UNARCHIVED';
ALTER TYPE "ActivityAction" ADD VALUE 'MEMBER_ADDED';
ALTER TYPE "ActivityAction" ADD VALUE 'MEMBER_REMOVED';
ALTER TYPE "ActivityAction" ADD VALUE 'MEMBER_ROLE_UPDATED';
ALTER TYPE "ActivityAction" ADD VALUE 'INVITATION_CREATED';
ALTER TYPE "ActivityAction" ADD VALUE 'INVITATION_REVOKED';
ALTER TYPE "ActivityAction" ADD VALUE 'INVITATION_ACCEPTED';

-- AlterTable
ALTER TABLE "activity_logs"
  ADD COLUMN "workspace_id" UUID NOT NULL,
  ADD COLUMN "project_id" UUID,
  ADD COLUMN "entity_type" VARCHAR(32) NOT NULL,
  ADD COLUMN "entity_id" UUID NOT NULL,
  ALTER COLUMN "task_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "activity_logs_workspace_id_created_at_idx" ON "activity_logs"("workspace_id", "created_at");
CREATE INDEX "activity_logs_project_id_created_at_idx" ON "activity_logs"("project_id", "created_at");

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
