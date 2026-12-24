import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspaceRole } from '@prisma/client';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { DemoDataController } from './demo-data.controller';
import { DemoDataService } from './demo-data.service';

describe('DemoDataService & DemoDataController', () => {
  const adminActor: CurrentUserContext = {
    userId: 'u-admin',
    email: 'admin@ej.local',
    name: 'Admin Owner',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.ADMIN,
  };

  it('forbids non-Admin roles from loading or resetting demo data', () => {
    const reflector = new Reflector();
    const roles = reflector.getAllAndOverride<WorkspaceRole[]>(ROLES_KEY, [
      DemoDataController.prototype.resetDemoData,
      DemoDataController,
    ]);
    expect(roles).toEqual([WorkspaceRole.ADMIN]);

    const guard = new RolesGuard(reflector);
    const makeCtx = (role: WorkspaceRole) =>
      ({
        getHandler: () => DemoDataController.prototype.resetDemoData,
        getClass: () => DemoDataController,
        switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(makeCtx(WorkspaceRole.PROJECT_MANAGER))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(makeCtx(WorkspaceRole.MEMBER))).toThrow(
      ForbiddenException,
    );
    expect(guard.canActivate(makeCtx(WorkspaceRole.ADMIN))).toBe(true);
  });

  it('loads demo data idempotently via upserts and isDemo=true markers', async () => {
    const userUpsert = jest
      .fn()
      .mockResolvedValueOnce({ id: 'u-demo-pm' })
      .mockResolvedValueOnce({ id: 'u-demo-dev' });
    const wmUpsert = jest
      .fn()
      .mockResolvedValueOnce({ id: 'wm-demo-pm' })
      .mockResolvedValueOnce({ id: 'wm-demo-dev' });
    const projectUpsert = jest
      .fn()
      .mockResolvedValueOnce({ id: 'p-demo-1' })
      .mockResolvedValueOnce({ id: 'p-demo-2' });
    const pmUpsert = jest.fn();
    const taskUpsert = jest.fn().mockImplementation(async ({ create }) => ({
      id: `t-${create.taskNumber}`,
      title: create.title,
      status: create.status,
    }));
    const commentCount = jest.fn().mockResolvedValue(1);
    const activityCount = jest.fn().mockResolvedValue(1);

    const prismaMock = {
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          user: { upsert: userUpsert },
          workspaceMember: { upsert: wmUpsert },
          project: { upsert: projectUpsert },
          projectMember: { upsert: pmUpsert },
          task: { upsert: taskUpsert },
          comment: { count: commentCount, create: jest.fn() },
          activityLog: { count: activityCount, create: jest.fn() },
        }),
      ),
    } as unknown as PrismaService;

    const service = new DemoDataService(prismaMock);
    const summary = await service.loadDemoData(adminActor);

    expect(summary.loaded).toBe(true);
    expect(summary.projects).toBe(2);
    expect(summary.tasks).toBe(4);
    // Second run with existing comments/activity creates 0 duplicate comments/activity
    expect(summary.comments).toBe(0);
    expect(summary.activityLogs).toBe(0);
  });

  it('resets ONLY isDemo=true records in dependency-safe order and preserves workspace, Admin, and real/template data', async () => {
    const deleteCalls: Array<{ model: string; where: unknown }> = [];
    const makeDeleteMany = (model: string, count: number) =>
      jest.fn().mockImplementation(async ({ where }) => {
        deleteCalls.push({ model, where });
        return { count };
      });

    const prismaMock = {
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          activityLog: { deleteMany: makeDeleteMany('activityLog', 4) },
          comment: { deleteMany: makeDeleteMany('comment', 1) },
          task: { deleteMany: makeDeleteMany('task', 4) },
          projectMember: { deleteMany: makeDeleteMany('projectMember', 3) },
          project: { deleteMany: makeDeleteMany('project', 2) },
          workspaceMember: {
            findMany: jest.fn().mockResolvedValue([
              { id: 'wm-demo-1', userId: 'u-demo-1' },
            ]),
            deleteMany: makeDeleteMany('workspaceMember', 1),
          },
          user: { deleteMany: makeDeleteMany('user', 1) },
        }),
      ),
    } as unknown as PrismaService;

    const service = new DemoDataService(prismaMock);
    const result = await service.resetDemoData(adminActor);

    expect(result.deleted).toEqual({
      activityLogs: 4,
      comments: 1,
      tasks: 4,
      projectMembers: 3,
      projects: 2,
      workspaceMembers: 1,
      users: 1,
    });

    // Dependency-safe order
    expect(deleteCalls.map((c) => c.model)).toEqual([
      'activityLog',
      'comment',
      'task',
      'projectMember',
      'project',
      'workspaceMember',
      'user',
    ]);

    // Every single deleteMany enforces isDemo: true (preserving manual & template records)
    for (const call of deleteCalls) {
      expect(call.where).toEqual(expect.objectContaining({ isDemo: true }));
    }

    // Admin owner is explicitly excluded from user deletion
    const userDeleteCall = deleteCalls.find((c) => c.model === 'user');
    expect(userDeleteCall?.where).toEqual(
      expect.objectContaining({
        id: expect.objectContaining({ not: adminActor.userId }),
      }),
    );
  });

  it('propagates transaction error on reset failure so no partial deletion commits', async () => {
    const prismaMock = {
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          activityLog: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
          comment: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
          task: {
            deleteMany: jest.fn().mockRejectedValue(new Error('Constraint failure')),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new DemoDataService(prismaMock);
    await expect(service.resetDemoData(adminActor)).rejects.toThrow(
      'Constraint failure',
    );
  });
});
