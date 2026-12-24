import { ForbiddenException } from '@nestjs/common';
import { WorkspaceRole } from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from './activity.service';

describe('ActivityService', () => {
  let service: ActivityService;
  let prismaMock: {
    task: { findFirst: jest.Mock };
    project: { findFirst: jest.Mock };
    projectMember: { findFirst: jest.Mock; findMany: jest.Mock };
    activityLog: { findMany: jest.Mock; count: jest.Mock };
  };

  const memberActor: CurrentUserContext = {
    userId: 'u-mem',
    email: 'mem@ej.local',
    name: 'Member',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.MEMBER,
  };

  beforeEach(() => {
    prismaMock = {
      task: { findFirst: jest.fn() },
      project: { findFirst: jest.fn() },
      projectMember: { findFirst: jest.fn(), findMany: jest.fn() },
      activityLog: { findMany: jest.fn(), count: jest.fn() },
    };
    service = new ActivityService(prismaMock as unknown as PrismaService);
  });

  it('forbids reading task activity if caller is not a project member', async () => {
    prismaMock.task.findFirst.mockResolvedValue({
      id: 't-1',
      projectId: 'p-1',
    });
    prismaMock.projectMember.findFirst.mockResolvedValue(null);

    await expect(
      service.listTaskActivity(memberActor, 't-1', {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('scopes workspace activity feed for non-Admins to their active projects', async () => {
    prismaMock.projectMember.findMany.mockResolvedValue([
      { projectId: 'p-1' },
      { projectId: 'p-2' },
    ]);
    prismaMock.activityLog.findMany.mockResolvedValue([]);
    prismaMock.activityLog.count.mockResolvedValue(0);

    await service.listWorkspaceActivity(memberActor, {});

    expect(prismaMock.activityLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          workspaceId: 'ws-1',
          projectId: { in: ['p-1', 'p-2'] },
        },
      }),
    );
  });
});
