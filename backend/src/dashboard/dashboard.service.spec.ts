import {
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  TaskStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prismaMock: {
    project: { findMany: jest.Mock };
    workspaceMember: { count: jest.Mock };
    invitation: { count: jest.Mock };
    projectMember: { findFirst: jest.Mock; findMany: jest.Mock };
    task: { findMany: jest.Mock };
    activityLog: { findMany: jest.Mock };
  };

  const baseActor = {
    userId: 'u-1',
    email: 'u1@ej.local',
    name: 'User One',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
  };

  beforeEach(() => {
    prismaMock = {
      project: { findMany: jest.fn() },
      workspaceMember: { count: jest.fn() },
      invitation: { count: jest.fn() },
      projectMember: { findFirst: jest.fn(), findMany: jest.fn() },
      task: { findMany: jest.fn() },
      activityLog: { findMany: jest.fn() },
    };
    service = new DashboardService(prismaMock as unknown as PrismaService);
  });

  it('scopes Admin dashboard to workspace-wide metrics and overdue/upcoming tasks', async () => {
    const pastDue = new Date(Date.now() - 86_400_000);
    const futureDue = new Date(Date.now() + 86_400_000);

    prismaMock.project.findMany.mockResolvedValue([
      {
        id: 'p-1',
        workspaceId: 'ws-1',
        key: 'CORE',
        name: 'Core',
        description: null,
        status: ProjectStatus.ACTIVE,
        isDemo: false,
        updatedAt: new Date(),
        tasks: [{ status: TaskStatus.TODO }, { status: TaskStatus.DONE }],
      },
    ]);
    prismaMock.workspaceMember.count.mockResolvedValue(4);
    prismaMock.invitation.count.mockResolvedValue(2);
    prismaMock.task.findMany.mockResolvedValue([
      {
        id: 't-over',
        projectId: 'p-1',
        taskNumber: 1,
        title: 'Overdue task',
        description: null,
        type: 'BUG',
        priority: 'HIGH',
        status: 'TODO',
        position: 100,
        dueDate: pastDue,
        isDemo: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        project: { id: 'p-1', key: 'CORE', name: 'Core' },
        reporter: { id: 'u-1', name: 'Admin', email: 'a@ej.local' },
        assignee: null,
      },
      {
        id: 't-up',
        projectId: 'p-1',
        taskNumber: 2,
        title: 'Upcoming task',
        description: null,
        type: 'TASK',
        priority: 'MEDIUM',
        status: 'IN_PROGRESS',
        position: 200,
        dueDate: futureDue,
        isDemo: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        project: { id: 'p-1', key: 'CORE', name: 'Core' },
        reporter: { id: 'u-1', name: 'Admin', email: 'a@ej.local' },
        assignee: null,
      },
    ]);
    prismaMock.activityLog.findMany.mockResolvedValue([]);

    const res = await service.getDashboard({
      ...baseActor,
      role: WorkspaceRole.ADMIN,
    } as CurrentUserContext);

    expect(res.role).toBe(WorkspaceRole.ADMIN);
    expect(res.overdueTasks).toHaveLength(1);
    expect(res.upcomingDueTasks).toHaveLength(1);
    expect(res.stats[2].value).toBe(4);
    expect(res.stats[3].value).toBe(2);
  });

  it('scopes Project Manager dashboard strictly to their single active MANAGER project', async () => {
    prismaMock.projectMember.findFirst.mockResolvedValue(null);

    const res = await service.getDashboard({
      ...baseActor,
      role: WorkspaceRole.PROJECT_MANAGER,
    } as CurrentUserContext);

    expect(prismaMock.projectMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          projectRole: ProjectMemberRole.MANAGER,
          status: MembershipStatus.ACTIVE,
        }),
      }),
    );
    expect(res.projects).toEqual([]);
    expect(res.stats[0].value).toBe(0);
  });

  it('scopes Member dashboard to assigned projects and tasks assigned to the Member', async () => {
    prismaMock.projectMember.findMany.mockResolvedValue([
      {
        projectId: 'p-2',
        project: {
          id: 'p-2',
          workspaceId: 'ws-1',
          key: 'WEB',
          name: 'Web',
          description: null,
          status: ProjectStatus.ACTIVE,
          isDemo: false,
          updatedAt: new Date(),
          tasks: [],
        },
      },
    ]);
    prismaMock.task.findMany.mockResolvedValue([]);
    prismaMock.activityLog.findMany.mockResolvedValue([]);

    await service.getDashboard({
      ...baseActor,
      role: WorkspaceRole.MEMBER,
    } as CurrentUserContext);

    expect(prismaMock.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projectId: { in: ['p-2'] },
          assigneeId: 'u-1',
        },
      }),
    );
  });
});
