import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipStatus, WorkspaceRole } from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type { ListActivityQueryDto } from './dto/activity.dto';

const ACTOR_SELECT = {
  id: true,
  name: true,
  email: true,
} as const;

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async listTaskActivity(
    actor: CurrentUserContext,
    taskId: string,
    query: ListActivityQueryDto,
  ) {
    const task = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        project: { workspaceId: actor.workspaceId },
      },
      select: { id: true, projectId: true },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    await this.assertProjectAccess(actor, task.projectId);

    return this.paginatedActivity({ taskId }, query);
  }

  async listProjectActivity(
    actor: CurrentUserContext,
    projectId: string,
    query: ListActivityQueryDto,
  ) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId: actor.workspaceId },
      select: { id: true },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    await this.assertProjectAccess(actor, projectId);

    return this.paginatedActivity({ projectId }, query);
  }

  async listWorkspaceActivity(
    actor: CurrentUserContext,
    query: ListActivityQueryDto,
  ) {
    if (actor.role === WorkspaceRole.ADMIN) {
      return this.paginatedActivity({ workspaceId: actor.workspaceId }, query);
    }

    const memberships = await this.prisma.projectMember.findMany({
      where: {
        status: MembershipStatus.ACTIVE,
        workspaceMember: {
          userId: actor.userId,
          status: MembershipStatus.ACTIVE,
        },
      },
      select: { projectId: true },
    });

    const projectIds = memberships.map((m) => m.projectId);
    return this.paginatedActivity(
      {
        workspaceId: actor.workspaceId,
        projectId: { in: projectIds },
      },
      query,
    );
  }

  private async paginatedActivity(
    where: Record<string, unknown>,
    query: ListActivityQueryDto,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: ACTOR_SELECT },
          task: {
            select: {
              id: true,
              taskNumber: true,
              title: true,
              project: { select: { key: true } },
            },
          },
        },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return {
      items: items.map((entry) => ({
        id: entry.id,
        workspaceId: entry.workspaceId,
        projectId: entry.projectId,
        taskId: entry.taskId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        metadata: entry.metadata,
        actor: entry.actor,
        taskCode: entry.task
          ? `${entry.task.project.key}-${entry.task.taskNumber}`
          : null,
        taskTitle: entry.task?.title ?? null,
        createdAt: entry.createdAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  private async assertProjectAccess(
    actor: CurrentUserContext,
    projectId: string,
  ): Promise<void> {
    if (actor.role === WorkspaceRole.ADMIN) return;

    const membership = await this.prisma.projectMember.findFirst({
      where: {
        projectId,
        status: MembershipStatus.ACTIVE,
        workspaceMember: {
          userId: actor.userId,
          status: MembershipStatus.ACTIVE,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You do not have access to this project');
    }
  }
}
