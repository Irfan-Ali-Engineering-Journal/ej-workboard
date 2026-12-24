-- AlterTable
ALTER TABLE "project_templates" ADD COLUMN "category" VARCHAR(64) NOT NULL DEFAULT 'Engineering';
ALTER TABLE "projects" ADD COLUMN "template_id" UUID;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "project_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
