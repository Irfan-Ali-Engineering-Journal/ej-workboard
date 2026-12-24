import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  MembershipStatus,
  ProjectStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCommentDto, ListCommentsQueryDto } from './dto/comments.dto';

const AUTHOR_SELECT = {
  id: true,
  name: true,
  email: true,
} as const;

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listComments(
    actor: CurrentUserContext,
    taskId: string,
    query: ListCommentsQueryDto,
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

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.comment.findMany({
        where: { taskId },
        skip,
        take: limit,
        orderBy: { createdAt: 'asc' },
        include: { author: { select: AUTHOR_SELECT } },
      }),
      this.prisma.comment.count({ where: { taskId } }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createComment(
    actor: CurrentUserContext,
    taskId: string,
    dto: CreateCommentDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: {
          id: taskId,
          project: { workspaceId: actor.workspaceId },
        },
        include: {
          project: { select: { id: true, status: true } },
        },
      });

      if (!task) {
        throw new NotFoundException('Task not found');
      }

      if (task.project.status !== ProjectStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot comment on tasks in an archived project',
        );
      }

      await this.assertProjectAccess(actor, task.projectId, tx);

      const comment = await tx.comment.create({
        data: {
          taskId: task.id,
          authorId: actor.userId,
          body: dto.body.trim(),
        },
        include: { author: { select: AUTHOR_SELECT } },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId: task.projectId,
          taskId: task.id,
          entityType: 'COMMENT',
          entityId: comment.id,
          actorId: actor.userId,
          action: ActivityAction.COMMENT_ADDED,
          metadata: { commentId: comment.id },
        },
      });

      return comment;
    });
  }

  async deleteComment(
    actor: CurrentUserContext,
    commentId: string,
  ): Promise<void> {
    const comment = await this.prisma.comment.findFirst({
      where: {
        id: commentId,
        task: { project: { workspaceId: actor.workspaceId } },
      },
      include: {
        task: { select: { projectId: true } },
      },
    });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    await this.assertProjectAccess(actor, comment.task.projectId);

    if (
      comment.authorId !== actor.userId &&
      actor.role !== WorkspaceRole.ADMIN
    ) {
      throw new ForbiddenException(
        'You can only delete your own comments',
      );
    }

    await this.prisma.comment.delete({ where: { id: comment.id } });
  }

  private async assertProjectAccess(
    actor: CurrentUserContext,
    projectId: string,
    db: { projectMember: PrismaService['projectMember'] } = this.prisma,
  ): Promise<void> {
    if (actor.role === WorkspaceRole.ADMIN) return;

    const membership = await db.projectMember.findFirst({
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
