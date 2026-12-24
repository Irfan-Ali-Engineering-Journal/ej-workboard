import { Injectable } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BUILTIN_TEMPLATES } from './template-definitions';

export async function seedBuiltinTemplates(
  prisma: Pick<PrismaClient, '$transaction'>,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (const tpl of BUILTIN_TEMPLATES) {
      const saved = await tx.projectTemplate.upsert({
        where: { slug: tpl.slug },
        update: {
          name: tpl.name,
          category: tpl.category,
          description: tpl.description,
          defaultKeyPrefix: tpl.defaultKeyPrefix,
        },
        create: {
          slug: tpl.slug,
          name: tpl.name,
          category: tpl.category,
          description: tpl.description,
          defaultKeyPrefix: tpl.defaultKeyPrefix,
        },
      });

      const existingCount = await tx.projectTemplateTask.count({
        where: { templateId: saved.id },
      });

      if (existingCount === 0) {
        await tx.projectTemplateTask.createMany({
          data: tpl.tasks.map((t) => ({
            templateId: saved.id,
            title: t.title,
            description: t.description,
            type: t.type,
            priority: t.priority,
            status: t.status,
            position: t.position,
          })),
        });
      }
    }
  });
}

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async listTemplates() {
    const count = await this.prisma.projectTemplate.count();
    if (count < BUILTIN_TEMPLATES.length) {
      await seedBuiltinTemplates(this.prisma);
    }

    const templates = await this.prisma.projectTemplate.findMany({
      orderBy: { name: 'asc' },
      include: {
        tasks: {
          orderBy: [{ status: 'asc' }, { position: 'asc' }],
        },
      },
    });

    return templates.map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      category: t.category,
      description: t.description,
      defaultKeyPrefix: t.defaultKeyPrefix,
      taskCount: t.tasks.length,
      tasks: t.tasks,
    }));
  }
}
