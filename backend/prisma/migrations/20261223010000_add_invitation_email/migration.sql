-- AlterTable
ALTER TABLE "invitations" ADD COLUMN "email" VARCHAR(255) NOT NULL;

-- CreateIndex
CREATE INDEX "invitations_workspace_id_email_status_idx" ON "invitations"("workspace_id", "email", "status");
