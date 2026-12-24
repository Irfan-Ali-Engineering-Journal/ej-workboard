import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  MembershipStatus,
  ProjectMemberRole,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ListMembersQueryDto,
  UpdateMemberRoleDto,
} from './dto/members.dto';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async listMembers(workspaceId: string, query: ListMembersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      workspaceId,
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.workspaceMember.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'asc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              isActive: true,
              isDemo: true,
            },
          },
          projectMemberships: {
            where: { status: MembershipStatus.ACTIVE },
            select: {
              projectId: true,
              projectRole: true,
            },
          },
        },
      }),
      this.prisma.workspaceMember.count({ where }),
    ]);

    return {
      items: items.map((m) => ({
        id: m.id,
        workspaceId: m.workspaceId,
        userId: m.userId,
        role: m.role,
        status: m.status,
        isDemo: m.isDemo,
        user: m.user,
        managedProjectId:
          m.projectMemberships.find(
            (pm) => pm.projectRole === ProjectMemberRole.MANAGER,
          )?.projectId ?? null,
        assignedProjectCount: m.projectMemberships.length,
        createdAt: m.createdAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async updateMemberRole(
    actor: CurrentUserContext,
    memberId: string,
    dto: UpdateMemberRoleDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.workspaceMember.findFirst({
        where: { id: memberId, workspaceId: actor.workspaceId },
        include: {
          user: {
            select: { id: true, email: true, name: true, isActive: true },
          },
        },
      });

      if (!target) {
        throw new NotFoundException('Workspace member not found');
      }

      if (target.status !== MembershipStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot update role of an inactive workspace member',
        );
      }

      if (
        target.role === WorkspaceRole.ADMIN &&
        dto.role !== WorkspaceRole.ADMIN
      ) {
        const activeAdmins = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM workspace_members
          WHERE workspace_id = ${actor.workspaceId}::uuid
            AND role = 'ADMIN'
            AND status = 'ACTIVE'
          FOR UPDATE
        `;
        if (activeAdmins.length <= 1) {
          throw new ConflictException(
            'Cannot demote the last active Admin in the workspace',
          );
        }
      }

      if (
        target.role === WorkspaceRole.PROJECT_MANAGER &&
        dto.role !== WorkspaceRole.PROJECT_MANAGER
      ) {
        await tx.projectMember.updateMany({
          where: {
            workspaceMemberId: target.id,
            projectRole: ProjectMemberRole.MANAGER,
            status: MembershipStatus.ACTIVE,
          },
          data: { projectRole: ProjectMemberRole.MEMBER },
        });
      }

      const updated = await tx.workspaceMember.update({
        where: { id: target.id },
        data: { role: dto.role },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          entityType: 'WORKSPACE_MEMBER',
          entityId: updated.id,
          actorId: actor.userId,
          action: ActivityAction.MEMBER_ROLE_UPDATED,
          metadata: { fromRole: target.role, toRole: dto.role },
        },
      });

      return {
        id: updated.id,
        workspaceId: updated.workspaceId,
        userId: updated.userId,
        role: updated.role,
        status: updated.status,
        user: target.user,
      };
    });
  }

  async removeMember(actor: CurrentUserContext, memberId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const target = await tx.workspaceMember.findFirst({
        where: { id: memberId, workspaceId: actor.workspaceId },
      });

      if (!target) {
        throw new NotFoundException('Workspace member not found');
      }

      if (target.status === MembershipStatus.INACTIVE) {
        throw new ConflictException('Workspace member is already inactive');
      }

      if (target.role === WorkspaceRole.ADMIN) {
        const activeAdmins = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM workspace_members
          WHERE workspace_id = ${actor.workspaceId}::uuid
            AND role = 'ADMIN'
            AND status = 'ACTIVE'
          FOR UPDATE
        `;
        if (activeAdmins.length <= 1) {
          throw new ConflictException(
            'Cannot remove the last active Admin in the workspace',
          );
        }
      }

      const now = new Date();

      await tx.workspaceMember.update({
        where: { id: target.id },
        data: { status: MembershipStatus.INACTIVE },
      });

      await tx.projectMember.updateMany({
        where: {
          workspaceMemberId: target.id,
          status: MembershipStatus.ACTIVE,
        },
        data: { status: MembershipStatus.INACTIVE },
      });

      await tx.user.update({
        where: { id: target.userId },
        data: { isActive: false },
      });

      await tx.refreshSession.updateMany({
        where: { userId: target.userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          entityType: 'WORKSPACE_MEMBER',
          entityId: target.id,
          actorId: actor.userId,
          action: ActivityAction.MEMBER_REMOVED,
          metadata: { userId: target.userId },
        },
      });
    });
  }
}
