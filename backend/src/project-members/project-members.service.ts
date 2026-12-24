import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AddProjectMemberDto,
  AssignProjectManagerDto,
} from './dto/project-members.dto';

@Injectable()
export class ProjectMembersService {
  constructor(private readonly prisma: PrismaService) {}

  async listProjectMembers(actor: CurrentUserContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId: actor.workspaceId },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    if (actor.role !== WorkspaceRole.ADMIN) {
      const callerMembership = await this.prisma.projectMember.findFirst({
        where: {
          projectId,
          status: MembershipStatus.ACTIVE,
          workspaceMember: {
            userId: actor.userId,
            status: MembershipStatus.ACTIVE,
          },
        },
      });
      if (!callerMembership) {
        throw new ForbiddenException('You do not have access to this project');
      }
    }

    const members = await this.prisma.projectMember.findMany({
      where: { projectId, status: MembershipStatus.ACTIVE },
      orderBy: { createdAt: 'asc' },
      include: {
        workspaceMember: {
          include: {
            user: {
              select: { id: true, email: true, name: true, isActive: true },
            },
          },
        },
      },
    });

    return members.map((m) => ({
      id: m.id,
      projectId: m.projectId,
      workspaceMemberId: m.workspaceMemberId,
      projectRole: m.projectRole,
      workspaceRole: m.workspaceMember.role,
      status: m.status,
      user: m.workspaceMember.user,
    }));
  }

  async addProjectMember(
    actor: CurrentUserContext,
    projectId: string,
    dto: AddProjectMemberDto,
  ) {
    const desiredRole = dto.projectRole ?? ProjectMemberRole.MEMBER;

    if (actor.role === WorkspaceRole.MEMBER) {
      throw new ForbiddenException('Members cannot manage project membership');
    }

    if (
      actor.role !== WorkspaceRole.ADMIN &&
      desiredRole === ProjectMemberRole.MANAGER
    ) {
      throw new ForbiddenException(
        'Only Admins can assign a Project Manager',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, workspaceId: actor.workspaceId },
      });
      if (!project) {
        throw new NotFoundException('Project not found');
      }
      if (project.status !== ProjectStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot modify members of an archived project',
        );
      }

      if (actor.role === WorkspaceRole.PROJECT_MANAGER) {
        const callerPm = await tx.projectMember.findFirst({
          where: {
            projectId,
            projectRole: ProjectMemberRole.MANAGER,
            status: MembershipStatus.ACTIVE,
            workspaceMember: {
              userId: actor.userId,
              status: MembershipStatus.ACTIVE,
            },
          },
        });
        if (!callerPm) {
          throw new ForbiddenException(
            'Project Managers can only manage members on their single assigned project',
          );
        }
      }

      const targetMember = await tx.workspaceMember.findFirst({
        where: {
          id: dto.workspaceMemberId,
          workspaceId: actor.workspaceId,
        },
        include: {
          user: {
            select: { id: true, email: true, name: true, isActive: true },
          },
        },
      });

      if (
        !targetMember ||
        targetMember.status !== MembershipStatus.ACTIVE ||
        !targetMember.user.isActive
      ) {
        throw new BadRequestException(
          'Target user must be an active member of the same workspace',
        );
      }

      if (desiredRole === ProjectMemberRole.MANAGER) {
        if (targetMember.role !== WorkspaceRole.PROJECT_MANAGER) {
          throw new BadRequestException(
            'Only users with the PROJECT_MANAGER workspace role can be assigned as project manager',
          );
        }

        const existingPmAssignments = await tx.$queryRaw<
          Array<{ id: string; project_id: string }>
        >`
          SELECT pm.id, pm.project_id
          FROM project_members pm
          JOIN projects p ON p.id = pm.project_id
          WHERE pm.workspace_member_id = ${targetMember.id}::uuid
            AND pm.project_role = 'MANAGER'
            AND pm.status = 'ACTIVE'
            AND p.status = 'ACTIVE'
          FOR UPDATE OF pm
        `;

        if (
          existingPmAssignments.some((row) => row.project_id !== projectId)
        ) {
          throw new ConflictException(
            'Project Manager already manages another active project',
          );
        }

        const currentProjectManager = await tx.projectMember.findFirst({
          where: {
            projectId,
            projectRole: ProjectMemberRole.MANAGER,
            status: MembershipStatus.ACTIVE,
            workspaceMemberId: { not: targetMember.id },
          },
        });
        if (currentProjectManager) {
          throw new ConflictException(
            'Project already has an active manager; use the manager reassignment endpoint',
          );
        }
      }

      const membership = await tx.projectMember.upsert({
        where: {
          projectId_workspaceMemberId: {
            projectId,
            workspaceMemberId: targetMember.id,
          },
        },
        update: {
          projectRole: desiredRole,
          status: MembershipStatus.ACTIVE,
        },
        create: {
          projectId,
          workspaceMemberId: targetMember.id,
          projectRole: desiredRole,
          status: MembershipStatus.ACTIVE,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId,
          entityType: 'PROJECT_MEMBER',
          entityId: membership.id,
          actorId: actor.userId,
          action: ActivityAction.MEMBER_ADDED,
          metadata: {
            userId: targetMember.user.id,
            projectRole: desiredRole,
          },
        },
      });

      return {
        id: membership.id,
        projectId: membership.projectId,
        workspaceMemberId: membership.workspaceMemberId,
        projectRole: membership.projectRole,
        status: membership.status,
        user: targetMember.user,
      };
    });
  }

  async assignProjectManager(
    actor: CurrentUserContext,
    projectId: string,
    dto: AssignProjectManagerDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, workspaceId: actor.workspaceId },
      });
      if (!project) {
        throw new NotFoundException('Project not found');
      }
      if (project.status !== ProjectStatus.ACTIVE) {
        throw new ConflictException(
          'Cannot assign a Project Manager to an archived project',
        );
      }

      const targetMember = await tx.workspaceMember.findFirst({
        where: {
          id: dto.workspaceMemberId,
          workspaceId: actor.workspaceId,
        },
        include: {
          user: {
            select: { id: true, email: true, name: true, isActive: true },
          },
        },
      });

      if (
        !targetMember ||
        targetMember.status !== MembershipStatus.ACTIVE ||
        !targetMember.user.isActive
      ) {
        throw new BadRequestException(
          'Target user must be an active member of the same workspace',
        );
      }

      if (targetMember.role !== WorkspaceRole.PROJECT_MANAGER) {
        throw new BadRequestException(
          'Target user must have the PROJECT_MANAGER workspace role',
        );
      }

      const existingPmAssignments = await tx.$queryRaw<
        Array<{ id: string; project_id: string }>
      >`
        SELECT pm.id, pm.project_id
        FROM project_members pm
        JOIN projects p ON p.id = pm.project_id
        WHERE pm.workspace_member_id = ${targetMember.id}::uuid
          AND pm.project_role = 'MANAGER'
          AND pm.status = 'ACTIVE'
          AND p.status = 'ACTIVE'
        FOR UPDATE OF pm
      `;

      if (existingPmAssignments.some((row) => row.project_id !== projectId)) {
        throw new ConflictException(
          'Project Manager already manages another active project',
        );
      }

      await tx.projectMember.updateMany({
        where: {
          projectId,
          projectRole: ProjectMemberRole.MANAGER,
          status: MembershipStatus.ACTIVE,
          workspaceMemberId: { not: targetMember.id },
        },
        data: {
          projectRole: ProjectMemberRole.MEMBER,
        },
      });

      const membership = await tx.projectMember.upsert({
        where: {
          projectId_workspaceMemberId: {
            projectId,
            workspaceMemberId: targetMember.id,
          },
        },
        update: {
          projectRole: ProjectMemberRole.MANAGER,
          status: MembershipStatus.ACTIVE,
        },
        create: {
          projectId,
          workspaceMemberId: targetMember.id,
          projectRole: ProjectMemberRole.MANAGER,
          status: MembershipStatus.ACTIVE,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId,
          entityType: 'PROJECT_MEMBER',
          entityId: membership.id,
          actorId: actor.userId,
          action: ActivityAction.MEMBER_ROLE_UPDATED,
          metadata: {
            userId: targetMember.user.id,
            projectRole: ProjectMemberRole.MANAGER,
          },
        },
      });

      return {
        id: membership.id,
        projectId: membership.projectId,
        workspaceMemberId: membership.workspaceMemberId,
        projectRole: membership.projectRole,
        status: membership.status,
        user: targetMember.user,
      };
    });
  }

  async removeProjectMember(
    actor: CurrentUserContext,
    projectId: string,
    workspaceMemberId: string,
  ): Promise<void> {
    if (actor.role === WorkspaceRole.MEMBER) {
      throw new ForbiddenException('Members cannot remove project members');
    }

    await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, workspaceId: actor.workspaceId },
      });
      if (!project) {
        throw new NotFoundException('Project not found');
      }

      if (actor.role === WorkspaceRole.PROJECT_MANAGER) {
        const callerPm = await tx.projectMember.findFirst({
          where: {
            projectId,
            projectRole: ProjectMemberRole.MANAGER,
            status: MembershipStatus.ACTIVE,
            workspaceMember: {
              userId: actor.userId,
              status: MembershipStatus.ACTIVE,
            },
          },
        });
        if (!callerPm) {
          throw new ForbiddenException(
            'Project Managers can only remove members on their single assigned project',
          );
        }
      }

      const target = await tx.projectMember.findFirst({
        where: {
          projectId,
          workspaceMemberId,
          status: MembershipStatus.ACTIVE,
        },
      });

      if (!target) {
        throw new NotFoundException('Active project member not found');
      }

      if (
        actor.role === WorkspaceRole.PROJECT_MANAGER &&
        target.projectRole === ProjectMemberRole.MANAGER
      ) {
        throw new ForbiddenException(
          'Project Managers cannot remove the project manager assignment',
        );
      }

      await tx.projectMember.update({
        where: { id: target.id },
        data: { status: MembershipStatus.INACTIVE },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId,
          entityType: 'PROJECT_MEMBER',
          entityId: target.id,
          actorId: actor.userId,
          action: ActivityAction.MEMBER_REMOVED,
          metadata: { workspaceMemberId },
        },
      });
    });
  }
}
