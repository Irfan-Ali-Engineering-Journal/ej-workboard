import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  TaskStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from './projects.service';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let prismaMock: {
    project: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const adminActor: CurrentUserContext = {
    userId: 'u-admin',
    email: 'admin@ej.local',
    name: 'Admin',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.ADMIN,
  };

  const memberActor: CurrentUserContext = {
    ...adminActor,
    userId: 'u-member',
    email: 'member@ej.local',
    name: 'Member',
    role: WorkspaceRole.MEMBER,
  };

  beforeEach(() => {
    prismaMock = {
      project: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    service = new ProjectsService(prismaMock as unknown as PrismaService);
  });

  it('rejects duplicate project key within the same workspace', async () => {
    prismaMock.project.findUnique.mockResolvedValue({ id: 'p-existing' });

    await expect(
      service.createProject(adminActor, {
        name: 'Core API',
        key: 'core',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('normalizes project key to uppercase on creation', async () => {
    prismaMock.project.findUnique.mockResolvedValue(null);
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        project: {
          create: jest.fn().mockResolvedValue({
            id: 'p-1',
            workspaceId: 'ws-1',
            key: 'CORE',
            name: 'Core API',
            description: null,
            status: ProjectStatus.ACTIVE,
            isDemo: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        activityLog: { create: jest.fn() },
      });
    });

    const res = await service.createProject(adminActor, {
      name: 'Core API',
      key: 'core',
    });

    expect(res.key).toBe('CORE');
    expect(res.taskCounts.total).toBe(0);
  });

  it('returns 404 for cross-workspace project access', async () => {
    prismaMock.project.findFirst.mockResolvedValue(null);

    await expect(
      service.getProjectById(adminActor, 'p-other-ws'),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns 403 when Member accesses a project they do not belong to', async () => {
    prismaMock.project.findFirst.mockResolvedValue({
      id: 'p-1',
      workspaceId: 'ws-1',
      key: 'CORE',
      name: 'Core API',
      description: null,
      status: ProjectStatus.ACTIVE,
      isDemo: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      members: [],
      tasks: [],
    });

    await expect(
      service.getProjectById(memberActor, 'p-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('computes progress summary across all 5 task statuses', async () => {
    prismaMock.project.findFirst.mockResolvedValue({
      id: 'p-1',
      workspaceId: 'ws-1',
      key: 'CORE',
      name: 'Core API',
      description: null,
      status: ProjectStatus.ACTIVE,
      isDemo: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      members: [
        {
          projectRole: ProjectMemberRole.MEMBER,
          workspaceMember: {
            userId: 'u-member',
            user: { id: 'u-member', name: 'Member' },
          },
        },
      ],
      tasks: [
        { status: TaskStatus.BACKLOG },
        { status: TaskStatus.TODO },
        { status: TaskStatus.IN_PROGRESS },
        { status: TaskStatus.IN_REVIEW },
        { status: TaskStatus.DONE },
        { status: TaskStatus.DONE },
      ],
    });

    const res = await service.getProjectById(memberActor, 'p-1');

    expect(res.taskCounts).toEqual({
      total: 6,
      backlog: 1,
      todo: 1,
      inProgress: 1,
      inReview: 1,
      done: 2,
    });
    expect(res.callerProjectRole).toBe(ProjectMemberRole.MEMBER);
  });

  it('rejects archiving an already archived project', async () => {
    prismaMock.project.findFirst.mockResolvedValue({
      id: 'p-1',
      workspaceId: 'ws-1',
      status: ProjectStatus.ARCHIVED,
    });

    await expect(
      service.setArchiveStatus(adminActor, 'p-1', ProjectStatus.ARCHIVED),
    ).rejects.toThrow(ConflictException);
  });

  it('creates real (non-demo) project and starter tasks atomically from a template', async () => {
    prismaMock.project.findUnique.mockResolvedValue(null);
    const taskCreate = jest.fn().mockResolvedValue({
      id: 't-1',
      status: TaskStatus.TODO,
      title: 'Define system architecture',
      type: 'TASK',
      priority: 'HIGH',
    });
    const activityCreate = jest.fn();

    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        projectTemplate: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tpl-1',
            slug: 'software-product-development',
            tasks: [
              {
                title: 'Define system architecture',
                description: 'Desc',
                type: 'TASK',
                priority: 'HIGH',
                status: TaskStatus.TODO,
                position: 100,
              },
            ],
          }),
        },
        project: {
          create: jest.fn().mockResolvedValue({
            id: 'p-1',
            workspaceId: 'ws-1',
            key: 'SPD',
            name: 'New Product',
            description: null,
            status: ProjectStatus.ACTIVE,
            templateId: 'tpl-1',
            isDemo: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        task: { create: taskCreate },
        activityLog: { create: activityCreate },
      });
    });

    const res = await service.createProject(adminActor, {
      name: 'New Product',
      key: 'spd',
      templateId: 'tpl-1',
    });

    expect(res.isDemo).toBe(false);
    expect(res.taskCounts.total).toBe(1);
    expect(res.taskCounts.todo).toBe(1);
    expect(taskCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isDemo: false,
          reporterId: adminActor.userId,
        }),
      }),
    );
    expect(activityCreate).toHaveBeenCalledTimes(2);
  });

  it('rejects unknown templateId and rolls back if task creation fails', async () => {
    prismaMock.project.findUnique.mockResolvedValue(null);
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        projectTemplate: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      });
    });

    await expect(
      service.createProject(adminActor, {
        name: 'Bad Template',
        key: 'BAD',
        templateId: '00000000-0000-0000-0000-000000000000',
      }),
    ).rejects.toThrow(BadRequestException);

    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        projectTemplate: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'tpl-1',
            slug: 'software-product-development',
            tasks: [
              {
                title: 'Task 1',
                description: null,
                type: 'TASK',
                priority: 'HIGH',
                status: TaskStatus.TODO,
                position: 100,
              },
            ],
          }),
        },
        project: {
          create: jest.fn().mockResolvedValue({
            id: 'p-1',
            key: 'SPD',
            name: 'Rollback',
          }),
        },
        activityLog: { create: jest.fn() },
        task: {
          create: jest.fn().mockRejectedValue(new Error('Task insert failed')),
        },
      });
    });

    await expect(
      service.createProject(adminActor, {
        name: 'Rollback',
        key: 'RBK',
        templateId: 'tpl-1',
      }),
    ).rejects.toThrow('Task insert failed');
  });

  it('demotes active MANAGER project memberships to MEMBER when archiving a project', async () => {
    prismaMock.project.findFirst.mockResolvedValue({
      id: 'p-1',
      workspaceId: 'ws-1',
      status: ProjectStatus.ACTIVE,
    });
    const pmUpdateMany = jest.fn();

    prismaMock.$transaction.mockImplementation(async (cb) =>
      cb({
        project: {
          update: jest.fn().mockResolvedValue({
            id: 'p-1',
            workspaceId: 'ws-1',
            key: 'CORE',
            name: 'Core API',
            description: null,
            status: ProjectStatus.ARCHIVED,
            isDemo: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            members: [],
            tasks: [],
          }),
        },
        projectMember: { updateMany: pmUpdateMany },
        activityLog: { create: jest.fn() },
      }),
    );

    const res = await service.setArchiveStatus(
      adminActor,
      'p-1',
      ProjectStatus.ARCHIVED,
    );

    expect(res.status).toBe(ProjectStatus.ARCHIVED);
    expect(pmUpdateMany).toHaveBeenCalledWith({
      where: {
        projectId: 'p-1',
        projectRole: ProjectMemberRole.MANAGER,
        status: MembershipStatus.ACTIVE,
      },
      data: { projectRole: ProjectMemberRole.MEMBER },
    });
  });
});
