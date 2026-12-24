import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ActivityAction,
  ProjectMemberRole,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  let service: TasksService;
  let prismaMock: {
    project: { findFirst: jest.Mock };
    projectMember: { findFirst: jest.Mock };
    task: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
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

  const pmActor: CurrentUserContext = {
    ...adminActor,
    userId: 'u-pm',
    email: 'pm@ej.local',
    name: 'PM',
    role: WorkspaceRole.PROJECT_MANAGER,
  };

  const memberActor: CurrentUserContext = {
    ...adminActor,
    userId: 'u-mem',
    email: 'mem@ej.local',
    name: 'Member',
    role: WorkspaceRole.MEMBER,
  };

  const sampleProject = {
    id: 'p-1',
    workspaceId: 'ws-1',
    status: ProjectStatus.ACTIVE,
  };

  beforeEach(() => {
    prismaMock = {
      project: { findFirst: jest.fn() },
      projectMember: { findFirst: jest.fn() },
      task: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    service = new TasksService(prismaMock as unknown as PrismaService);
  });

  describe('createTask', () => {
    it('allows Member to create self-assigned task and records TASK_CREATED activity', async () => {
      const activityCreate = jest.fn();
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
          $queryRaw: jest.fn().mockResolvedValue([{ id: 'pm-1' }]),
          task: {
            aggregate: jest
              .fn()
              .mockResolvedValueOnce({ _max: { taskNumber: 4 } })
              .mockResolvedValueOnce({ _max: { position: 200 } }),
            create: jest.fn().mockResolvedValue({
              id: 't-5',
              projectId: 'p-1',
              taskNumber: 5,
              title: 'Fix auth edge case',
              description: null,
              type: TaskType.BUG,
              priority: TaskPriority.HIGH,
              status: TaskStatus.BACKLOG,
              position: 300,
              dueDate: null,
              isDemo: false,
              createdAt: new Date(),
              updatedAt: new Date(),
              project: { id: 'p-1', key: 'CORE', name: 'Core' },
              reporter: { id: 'u-mem', name: 'Member', email: 'mem@ej.local' },
              assignee: { id: 'u-mem', name: 'Member', email: 'mem@ej.local' },
            }),
          },
          activityLog: { create: activityCreate },
        });
      });

      const res = await service.createTask(memberActor, 'p-1', {
        title: 'Fix auth edge case',
        type: TaskType.BUG,
        priority: TaskPriority.HIGH,
        assigneeId: memberActor.userId,
      });

      expect(res.code).toBe('CORE-5');
      expect(activityCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: ActivityAction.TASK_CREATED,
          }),
        }),
      );
    });

    it('forbids Member from assigning a new task to another user', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
        });
      });

      await expect(
        service.createTask(memberActor, 'p-1', {
          title: 'Task for someone else',
          type: TaskType.TASK,
          priority: TaskPriority.MEDIUM,
          assigneeId: 'u-other',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects assigning task to a user who is not an active project member', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MANAGER }),
          },
          $queryRaw: jest.fn().mockResolvedValue([]),
        });
      });

      await expect(
        service.createTask(adminActor, 'p-1', {
          title: 'Invalid assignee task',
          type: TaskType.TASK,
          priority: TaskPriority.LOW,
          assigneeId: 'u-outsider',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });
  });

  describe('updateTask & permissions', () => {
    it('forbids Member from updating status on tasks not assigned to them', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              status: TaskStatus.TODO,
              reporterId: 'u-admin',
              assigneeId: 'u-other',
              project: sampleProject,
            }),
          },
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
        });
      });

      await expect(
        service.updateTaskStatus(memberActor, 't-1', {
          status: TaskStatus.IN_PROGRESS,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('forbids Member from editing non-status fields on tasks they neither reported nor own', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              status: TaskStatus.TODO,
              reporterId: 'u-admin',
              assigneeId: 'u-other',
              project: sampleProject,
            }),
          },
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
        });
      });

      await expect(
        service.updateTask(memberActor, 't-1', { title: 'Hijacked title' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('enforces Member rules when a Project Manager acts as MEMBER on another project', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-2',
              projectId: 'p-2',
              status: TaskStatus.TODO,
              reporterId: 'u-admin',
              assigneeId: 'u-other',
              project: { ...sampleProject, id: 'p-2' },
            }),
          },
          project: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ ...sampleProject, id: 'p-2' }),
          },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
        });
      });

      await expect(
        service.updateTask(pmActor, 't-2', { assigneeId: 'u-someone' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows Member to update status of their own assigned task and logs TASK_STATUS_CHANGED', async () => {
      const createMany = jest.fn();
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              status: TaskStatus.TODO,
              reporterId: 'u-admin',
              assigneeId: memberActor.userId,
              project: sampleProject,
            }),
            update: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              taskNumber: 1,
              title: 'Assigned task',
              description: null,
              type: TaskType.TASK,
              priority: TaskPriority.MEDIUM,
              status: TaskStatus.IN_PROGRESS,
              position: 100,
              dueDate: null,
              isDemo: false,
              createdAt: new Date(),
              updatedAt: new Date(),
              project: { id: 'p-1', key: 'CORE', name: 'Core' },
              reporter: { id: 'u-admin', name: 'Admin', email: 'admin@ej.local' },
              assignee: { id: 'u-mem', name: 'Member', email: 'mem@ej.local' },
            }),
          },
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
          activityLog: { createMany },
        });
      });

      const res = await service.updateTaskStatus(memberActor, 't-1', {
        status: TaskStatus.IN_PROGRESS,
      });

      expect(res.status).toBe(TaskStatus.IN_PROGRESS);
      expect(createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            action: ActivityAction.TASK_STATUS_CHANGED,
            metadata: { from: TaskStatus.TODO, to: TaskStatus.IN_PROGRESS },
          }),
        ],
      });
    });
  });

  describe('access, deletion, and listing', () => {
    it('forbids Member from deleting tasks', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
            }),
          },
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
        });
      });

      await expect(service.deleteTask(memberActor, 't-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('returns 404 for cross-workspace task lookup', async () => {
      prismaMock.task.findFirst.mockResolvedValue(null);

      await expect(
        service.getTaskById(adminActor, 't-other-ws'),
      ).rejects.toThrow(NotFoundException);
    });

    it('paginates and filters project tasks', async () => {
      prismaMock.project.findFirst.mockResolvedValue(sampleProject);
      prismaMock.projectMember.findFirst.mockResolvedValue({
        projectRole: ProjectMemberRole.MEMBER,
      });
      prismaMock.task.findMany.mockResolvedValue([]);
      prismaMock.task.count.mockResolvedValue(25);

      const res = await service.listProjectTasks(memberActor, 'p-1', {
        status: TaskStatus.TODO,
        priority: TaskPriority.HIGH,
        page: 2,
        limit: 10,
      });

      expect(res.meta).toEqual({
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
      });
      expect(prismaMock.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: expect.objectContaining({
            projectId: 'p-1',
            status: TaskStatus.TODO,
            priority: TaskPriority.HIGH,
          }),
        }),
      );
    });
  });

  describe('moveTask (Kanban ordering)', () => {
    it('forbids Member from moving a task not assigned to them', async () => {
      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              status: TaskStatus.TODO,
              assigneeId: 'u-other',
              project: sampleProject,
            }),
          },
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
        });
      });

      await expect(
        service.moveTask(memberActor, 't-1', {
          status: TaskStatus.IN_PROGRESS,
          position: 0,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('reorders tasks deterministically across columns and logs TASK_MOVED', async () => {
      const taskUpdate = jest.fn();
      const activityCreate = jest.fn();

      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          task: {
            findFirst: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              status: TaskStatus.TODO,
              assigneeId: memberActor.userId,
              project: sampleProject,
            }),
            update: taskUpdate,
            findUniqueOrThrow: jest.fn().mockResolvedValue({
              id: 't-1',
              projectId: 'p-1',
              taskNumber: 1,
              title: 'Moved task',
              description: null,
              type: TaskType.TASK,
              priority: TaskPriority.MEDIUM,
              status: TaskStatus.IN_PROGRESS,
              position: 100,
              dueDate: null,
              isDemo: false,
              createdAt: new Date(),
              updatedAt: new Date(),
              project: { id: 'p-1', key: 'CORE', name: 'Core' },
              reporter: { id: 'u-admin', name: 'Admin', email: 'admin@ej.local' },
              assignee: { id: 'u-mem', name: 'Member', email: 'mem@ej.local' },
            }),
          },
          project: { findFirst: jest.fn().mockResolvedValue(sampleProject) },
          projectMember: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
          },
          $queryRaw: jest.fn().mockResolvedValue([
            { id: 't-1', status: TaskStatus.TODO, position: 100 },
            { id: 't-2', status: TaskStatus.IN_PROGRESS, position: 100 },
          ]),
          activityLog: { create: activityCreate },
        });
      });

      const res = await service.moveTask(memberActor, 't-1', {
        status: TaskStatus.IN_PROGRESS,
        position: 0,
      });

      expect(res.status).toBe(TaskStatus.IN_PROGRESS);
      expect(taskUpdate).toHaveBeenCalledWith({
        where: { id: 't-1' },
        data: { status: TaskStatus.IN_PROGRESS, position: 100 },
      });
      expect(taskUpdate).toHaveBeenCalledWith({
        where: { id: 't-2' },
        data: { position: 200 },
      });
      expect(activityCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: ActivityAction.TASK_MOVED,
          }),
        }),
      );
    });
  });
});
