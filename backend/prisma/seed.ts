import { MembershipStatus, PrismaClient, WorkspaceRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { DemoDataService } from '../src/demo-data/demo-data.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { seedBuiltinTemplates } from '../src/templates/templates.service';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Always seed the 4 built-in project templates idempotently.
  await seedBuiltinTemplates(prisma);

  const demoAdminPassword = process.env.DEMO_ADMIN_PASSWORD?.trim();
  if (!demoAdminPassword) {
    console.log(
      '[seed] Built-in project templates seeded. Skipping demo workspace/user seeding because DEMO_ADMIN_PASSWORD is not set. To seed local demo data, set DEMO_ADMIN_PASSWORD (min 8 chars) and re-run.',
    );
    return;
  }

  if (demoAdminPassword.length < 8) {
    throw new Error('DEMO_ADMIN_PASSWORD must be at least 8 characters long');
  }

  const adminEmail =
    process.env.DEMO_ADMIN_EMAIL?.trim().toLowerCase() ||
    'demo.admin@ejworkboard.local';
  const passwordHash = await bcrypt.hash(demoAdminPassword, 10);

  const { adminUser, workspace } = await prisma.$transaction(async (tx) => {
    const ws = await tx.workspace.upsert({
      where: { slug: 'ej-demo-workspace' },
      update: { name: 'EJ Demo Workspace' },
      create: { name: 'EJ Demo Workspace', slug: 'ej-demo-workspace' },
    });

    const admin = await tx.user.upsert({
      where: { email: adminEmail },
      update: { name: 'Demo Admin', passwordHash, isActive: true, isDemo: false },
      create: {
        email: adminEmail,
        name: 'Demo Admin',
        passwordHash,
        isActive: true,
        isDemo: false,
      },
    });

    await tx.workspaceMember.upsert({
      where: { userId: admin.id },
      update: { role: WorkspaceRole.ADMIN, status: MembershipStatus.ACTIVE, isDemo: false },
      create: {
        workspaceId: ws.id,
        userId: admin.id,
        role: WorkspaceRole.ADMIN,
        status: MembershipStatus.ACTIVE,
        isDemo: false,
      },
    });

    return { adminUser: admin, workspace: ws };
  });

  const demoService = new DemoDataService(prisma as unknown as PrismaService);
  const summary = await demoService.loadDemoData({
    userId: adminUser.id,
    email: adminUser.email,
    name: adminUser.name,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    workspaceSlug: workspace.slug,
    role: WorkspaceRole.ADMIN,
  });

  console.log('[seed] Demo data seeded:', summary);
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
