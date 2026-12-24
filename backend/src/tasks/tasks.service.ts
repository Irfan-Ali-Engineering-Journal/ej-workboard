import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ActivityAction,
  MembershipStatus,
  Prisma,
  ProjectMemberRole,
  ProjectStatus,
  TaskStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateTaskDto,
  ListTasksQueryDto,
  MoveTaskDto,
  UpdateTaskDto,
  UpdateTaskStatusDto,
} from './dto/tasks.dto';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
} as const;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async createTask(
    actor: CurrentUserContext,
    projectId: string,
    dto: CreateTaskDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const { project, callerProjectRole } = await this.requireProjectAccess(
        tx,
        actor,
        projectId,
      );

      if (project.status !== ProjectStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot create tasks in an archived project',
        );
      }

      const isManagerOrAdmin =
        actor.role === WorkspaceRole.ADMIN ||
        callerProjectRole === ProjectMemberRole.MANAGER;

      const requestedAssigneeId = dto.assigneeId ?? null;
      if (
        !isManagerOrAdmin &&
        requestedAssigneeId !== null &&
        requestedAssigneeId !== actor.userId
      ) {
        throw new ForbiddenException(
          'Members cannot assign tasks to other people',
        );
      }

      if (requestedAssigneeId !== null) {
        await this.assertActiveProjectMember(
          tx,
          projectId,
          requestedAssigneeId,
        );
      }

      const targetStatus = dto.status ?? TaskStatus.BACKLOG;

      // Serialize taskNumber allocation per project to prevent concurrent P2002 collisions.
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId}::uuid FOR UPDATE`;

      const maxNumberRow = await tx.task.aggregate({
        where: { projectId },
        _max: { taskNumber: true },
      });
      const nextTaskNumber = (maxNumberRow._max.taskNumber ?? 0) + 1;

      const maxPosRow = await tx.task.aggregate({
        where: { projectId, status: targetStatus },
        _max: { position: true },
      });
      const nextPosition = (maxPosRow._max.position ?? 0) + 100;

      const task = await tx.task.create({
        data: {
          projectId,
          taskNumber: nextTaskNumber,
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          type: dto.type,
          priority: dto.priority,
          status: targetStatus,
          position: nextPosition,
          reporterId: actor.userId,
          assigneeId: requestedAssigneeId,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        },
        include: {
          project: { select: { id: true, key: true, name: true } },
          reporter: { select: USER_SELECT },
          assignee: { select: USER_SELECT },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId,
          taskId: task.id,
          entityType: 'TASK',
          entityId: task.id,
          actorId: actor.userId,
          action: ActivityAction.TASK_CREATED,
          metadata: {
            title: task.title,
            type: task.type,
            priority: task.priority,
            status: task.status,
          },
        },
      });

      return this.formatTask(task);
    });
  }

  async listProjectTasks(
    actor: CurrentUserContext,
    projectId: string,
    query: ListTasksQueryDto,
  ) {
    await this.requireProjectAccess(this.prisma, actor, projectId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.TaskWhereInput = {
      projectId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.task.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
        include: {
          project: { select: { id: true, key: true, name: true } },
          reporter: { select: USER_SELECT },
          assignee: { select: USER_SELECT },
        },
      }),
      this.prisma.task.count({ where }),
    ]);

    return {
      items: items.map((t) => this.formatTask(t)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getTaskById(actor: CurrentUserContext, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        project: { workspaceId: actor.workspaceId },
      },
      include: {
        project: { select: { id: true, key: true, name: true } },
        reporter: { select: USER_SELECT },
        assignee: { select: USER_SELECT },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    await this.requireProjectAccess(this.prisma, actor, task.projectId);
    return this.formatTask(task);
  }

  async updateTask(
    actor: CurrentUserContext,
    taskId: string,
    dto: UpdateTaskDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: {
          id: taskId,
          project: { workspaceId: actor.workspaceId },
        },
        include: {
          project: { select: { id: true, status: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException('Task not found');
      }

      if (existing.project.status !== ProjectStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot modify tasks in an archived project',
        );
      }

      const { callerProjectRole } = await this.requireProjectAccess(
        tx,
        actor,
        existing.projectId,
      );

      const isManagerOrAdmin =
        actor.role === WorkspaceRole.ADMIN ||
        callerProjectRole === ProjectMemberRole.MANAGER;

      const hasNonStatusEdits =
        dto.title !== undefined ||
        dto.description !== undefined ||
        dto.type !== undefined ||
        dto.priority !== undefined ||
        dto.dueDate !== undefined;

      if (!isManagerOrAdmin) {
        if (dto.assigneeId !== undefined) {
          if (dto.assigneeId !== actor.userId) {
            throw new ForbiddenException(
              'Members cannot assign or reassign tasks to other people',
            );
          }
          if (
            existing.assigneeId !== null &&
            existing.assigneeId !== actor.userId
          ) {
            throw new ForbiddenException(
              'Members cannot reassign a task already assigned to someone else',
            );
          }
        }

        if (
          dto.status !== undefined &&
          dto.status !== existing.status &&
          existing.assigneeId !== actor.userId
        ) {
          throw new ForbiddenException(
            'Members can only update status for tasks assigned to them',
          );
        }

        if (
          hasNonStatusEdits &&
          existing.reporterId !== actor.userId &&
          existing.assigneeId !== actor.userId
        ) {
          throw new ForbiddenException(
            'Members can only edit tasks they reported or are assigned to',
          );
        }
      }

      if (dto.assigneeId !== undefined && dto.assigneeId !== null) {
        await this.assertActiveProjectMember(
          tx,
          existing.projectId,
          dto.assigneeId,
        );
      }

      const updateData: Prisma.TaskUncheckedUpdateInput = {};
      if (dto.title !== undefined) updateData.title = dto.title.trim();
      if (dto.description !== undefined) {
        updateData.description = dto.description?.trim() ?? null;
      }
      if (dto.type !== undefined) updateData.type = dto.type;
      if (dto.priority !== undefined) updateData.priority = dto.priority;
      if (dto.status !== undefined) updateData.status = dto.status;
      if (dto.assigneeId !== undefined) updateData.assigneeId = dto.assigneeId;
      if (dto.dueDate !== undefined) {
        updateData.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
      }

      const updated = await tx.task.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          project: { select: { id: true, key: true, name: true } },
          reporter: { select: USER_SELECT },
          assignee: { select: USER_SELECT },
        },
      });

      const logs: Prisma.ActivityLogCreateManyInput[] = [];
      if (dto.status !== undefined && dto.status !== existing.status) {
        logs.push({
          workspaceId: actor.workspaceId,
          projectId: existing.projectId,
          taskId: existing.id,
          entityType: 'TASK',
          entityId: existing.id,
          actorId: actor.userId,
          action: ActivityAction.TASK_STATUS_CHANGED,
          metadata: { from: existing.status, to: dto.status },
        });
      }
      if (
        dto.assigneeId !== undefined &&
        dto.assigneeId !== existing.assigneeId
      ) {
        logs.push({
          workspaceId: actor.workspaceId,
          projectId: existing.projectId,
          taskId: existing.id,
          entityType: 'TASK',
          entityId: existing.id,
          actorId: actor.userId,
          action: ActivityAction.TASK_ASSIGNED,
          metadata: { from: existing.assigneeId, to: dto.assigneeId },
        });
      }
      if (hasNonStatusEdits) {
        logs.push({
          workspaceId: actor.workspaceId,
          projectId: existing.projectId,
          taskId: existing.id,
          entityType: 'TASK',
          entityId: existing.id,
          actorId: actor.userId,
          action: ActivityAction.TASK_UPDATED,
          metadata: {
            fields: [
              ...(dto.title !== undefined ? ['title'] : []),
              ...(dto.description !== undefined ? ['description'] : []),
              ...(dto.type !== undefined ? ['type'] : []),
              ...(dto.priority !== undefined ? ['priority'] : []),
              ...(dto.dueDate !== undefined ? ['dueDate'] : []),
            ],
          },
        });
      }

      if (logs.length > 0) {
        await tx.activityLog.createMany({ data: logs });
      }

      return this.formatTask(updated);
    });
  }

  async updateTaskStatus(
    actor: CurrentUserContext,
    taskId: string,
    dto: UpdateTaskStatusDto,
  ) {
    return this.updateTask(actor, taskId, { status: dto.status });
  }

  async moveTask(
    actor: CurrentUserContext,
    taskId: string,
    dto: MoveTaskDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: {
          id: taskId,
          project: { workspaceId: actor.workspaceId },
        },
        include: {
          project: { select: { id: true, status: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException('Task not found');
      }

      if (existing.project.status !== ProjectStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot move tasks in an archived project',
        );
      }

      const { callerProjectRole } = await this.requireProjectAccess(
        tx,
        actor,
        existing.projectId,
      );

      const isManagerOrAdmin =
        actor.role === WorkspaceRole.ADMIN ||
        callerProjectRole === ProjectMemberRole.MANAGER;

      if (!isManagerOrAdmin && existing.assigneeId !== actor.userId) {
        throw new ForbiddenException(
          'Members can only move tasks assigned to them',
        );
      }

      const lockedTasks = await tx.$queryRaw<
        Array<{ id: string; status: TaskStatus; position: number }>
      >`
        SELECT id, status, position
        FROM tasks
        WHERE project_id = ${existing.projectId}::uuid
        ORDER BY position ASC, created_at ASC
        FOR UPDATE
      `;

      const sourceStatus = existing.status;
      const targetStatus = dto.status;

      const targetColumnIds = lockedTasks
        .filter((t) => t.status === targetStatus && t.id !== taskId)
        .map((t) => t.id);

      const clampedIndex = Math.max(
        0,
        Math.min(dto.position, targetColumnIds.length),
      );
      targetColumnIds.splice(clampedIndex, 0, taskId);

      for (let idx = 0; idx < targetColumnIds.length; idx += 1) {
        const id = targetColumnIds[idx];
        const nextPos = (idx + 1) * 100;
        await tx.task.update({
          where: { id },
          data: {
            ...(id === taskId ? { status: targetStatus } : {}),
            position: nextPos,
          },
        });
      }

      if (sourceStatus !== targetStatus) {
        const sourceColumnIds = lockedTasks
          .filter((t) => t.status === sourceStatus && t.id !== taskId)
          .map((t) => t.id);
        for (let idx = 0; idx < sourceColumnIds.length; idx += 1) {
          await tx.task.update({
            where: { id: sourceColumnIds[idx] },
            data: { position: (idx + 1) * 100 },
          });
        }
      }

      const updated = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: {
          project: { select: { id: true, key: true, name: true } },
          reporter: { select: USER_SELECT },
          assignee: { select: USER_SELECT },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId: existing.projectId,
          taskId: existing.id,
          entityType: 'TASK',
          entityId: existing.id,
          actorId: actor.userId,
          action: ActivityAction.TASK_MOVED,
          metadata: {
            fromStatus: sourceStatus,
            toStatus: targetStatus,
            position: updated.position,
          },
        },
      });

      return this.formatTask(updated);
    });
  }

  async deleteTask(actor: CurrentUserContext, taskId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: {
          id: taskId,
          project: { workspaceId: actor.workspaceId },
        },
      });

      if (!existing) {
        throw new NotFoundException('Task not found');
      }

      const { callerProjectRole } = await this.requireProjectAccess(
        tx,
        actor,
        existing.projectId,
      );

      if (
        actor.role !== WorkspaceRole.ADMIN &&
        callerProjectRole !== ProjectMemberRole.MANAGER
      ) {
        throw new ForbiddenException(
          'Only Admins or the project manager can delete tasks',
        );
      }

      await tx.task.delete({ where: { id: existing.id } });
    });
  }

  private async requireProjectAccess(
    db: Prisma.TransactionClient | PrismaService,
    actor: CurrentUserContext,
    projectId: string,
  ): Promise<{
    project: { id: string; workspaceId: string; status: ProjectStatus };
    callerProjectRole: ProjectMemberRole | null;
  }> {
    const project = await db.project.findFirst({
      where: { id: projectId, workspaceId: actor.workspaceId },
      select: { id: true, workspaceId: true, status: true },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const membership = await db.projectMember.findFirst({
      where: {
        projectId,
        status: MembershipStatus.ACTIVE,
        workspaceMember: {
          userId: actor.userId,
          status: MembershipStatus.ACTIVE,
        },
      },
      select: { projectRole: true },
    });

    if (actor.role !== WorkspaceRole.ADMIN && !membership) {
      throw new ForbiddenException('You do not have access to this project');
    }

    return {
      project,
      callerProjectRole: membership?.projectRole ?? null,
    };
  }

  private async assertActiveProjectMember(
    tx: Prisma.TransactionClient,
    projectId: string,
    userId: string,
  ): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT pm.id
      FROM project_members pm
      JOIN workspace_members wm ON wm.id = pm.workspace_member_id
      JOIN users u ON u.id = wm.user_id
      WHERE pm.project_id = ${projectId}::uuid
        AND wm.user_id = ${userId}::uuid
        AND pm.status = 'ACTIVE'
        AND wm.status = 'ACTIVE'
        AND u.is_active = true
      FOR UPDATE OF pm
    `;

    if (rows.length === 0) {
      throw new UnprocessableEntityException(
        'Assignee must be an active member of this project',
      );
    }
  }

  private formatTask(task: {
    id: string;
    projectId: string;
    taskNumber: number;
    title: string;
    description: string | null;
    type: string;
    priority: string;
    status: string;
    position: number;
    dueDate: Date | null;
    isDemo: boolean;
    createdAt: Date;
    updatedAt: Date;
    project: { id: string; key: string; name: string };
    reporter: { id: string; name: string; email: string };
    assignee: { id: string; name: string; email: string } | null;
  }) {
    return {
      id: task.id,
      projectId: task.projectId,
      projectKey: task.project.key,
      projectName: task.project.name,
      taskNumber: task.taskNumber,
      code: `${task.project.key}-${task.taskNumber}`,
      title: task.title,
      description: task.description,
      type: task.type,
      priority: task.priority,
      status: task.status,
      position: task.position,
      reporter: task.reporter,
      assignee: task.assignee,
      dueDate: task.dueDate,
      isDemo: task.isDemo,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }
}
