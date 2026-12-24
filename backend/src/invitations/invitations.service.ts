import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ActivityAction,
  InvitationStatus,
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  WorkspaceRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import type { CurrentUserContext } from '../auth/types/auth-context';
import {
  generateOpaqueToken,
  parseDurationToMs,
  sha256Hex,
} from '../common/utils/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AcceptInvitationDto,
  CreateInvitationDto,
  ListInvitationsQueryDto,
} from './dto/invitations.dto';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  async createInvitation(
    actor: CurrentUserContext,
    dto: CreateInvitationDto,
  ) {
    const email = dto.email.trim().toLowerCase();

    const existingMember = await this.prisma.workspaceMember.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        status: MembershipStatus.ACTIVE,
        user: { email },
      },
    });
    if (existingMember) {
      throw new ConflictException(
        'An active workspace member already exists for this email',
      );
    }

    const existingPending = await this.prisma.invitation.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        email,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
    });
    if (existingPending) {
      throw new ConflictException(
        'A pending invitation already exists for this email',
      );
    }

    const rawAssignments = dto.projectAssignments ?? [];
    const normalizedAssignments = this.validateProjectAssignments(
      dto.role,
      rawAssignments,
    );

    if (normalizedAssignments.length > 0) {
      const projectIds = normalizedAssignments.map((a) => a.projectId);
      const validProjects = await this.prisma.project.findMany({
        where: {
          id: { in: projectIds },
          workspaceId: actor.workspaceId,
          status: ProjectStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (validProjects.length !== projectIds.length) {
        throw new BadRequestException(
          'One or more project assignments are invalid or belong to another workspace',
        );
      }
    }

    const defaultTtlHours =
      this.configService.get<number>('INVITATION_TTL_HOURS') ?? 72;
    const ttlHours = dto.expiresInHours ?? defaultTtlHours;
    const expiresAt = new Date(Date.now() + ttlHours * 3_600_000);

    const rawToken = generateOpaqueToken();
    const tokenHash = sha256Hex(rawToken);

    const invitation = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invitation.create({
        data: {
          workspaceId: actor.workspaceId,
          invitedById: actor.userId,
          email,
          role: dto.role,
          status: InvitationStatus.PENDING,
          tokenHash,
          expiresAt,
          ...(normalizedAssignments.length > 0
            ? {
                projectAssignments: {
                  create: normalizedAssignments,
                },
              }
            : {}),
        },
        include: {
          projectAssignments: {
            include: {
              project: {
                select: { id: true, key: true, name: true },
              },
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          entityType: 'INVITATION',
          entityId: created.id,
          actorId: actor.userId,
          action: ActivityAction.INVITATION_CREATED,
          metadata: { role: created.role },
        },
      });

      return created;
    });

    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    const inviteUrl = `${frontendUrl.replace(/\/+$/, '')}/invite/${rawToken}`;

    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      inviteUrl,
      projectAssignments: invitation.projectAssignments.map((pa) => ({
        projectId: pa.project.id,
        projectKey: pa.project.key,
        projectName: pa.project.name,
        projectRole: pa.projectRole,
      })),
    };
  }

  async listInvitations(workspaceId: string, query: ListInvitationsQueryDto) {
    const items = await this.prisma.invitation.findMany({
      where: {
        workspaceId,
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        invitedBy: {
          select: { id: true, name: true, email: true },
        },
        projectAssignments: {
          include: {
            project: {
              select: { id: true, key: true, name: true },
            },
          },
        },
      },
    });

    return items.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      status: inv.status,
      expiresAt: inv.expiresAt,
      acceptedAt: inv.acceptedAt,
      revokedAt: inv.revokedAt,
      createdAt: inv.createdAt,
      invitedBy: inv.invitedBy,
      projectAssignments: inv.projectAssignments.map((pa) => ({
        projectId: pa.project.id,
        projectKey: pa.project.key,
        projectName: pa.project.name,
        projectRole: pa.projectRole,
      })),
    }));
  }

  async revokeInvitation(
    actor: CurrentUserContext,
    invitationId: string,
  ): Promise<void> {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id: invitationId, workspaceId: actor.workspaceId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new ConflictException('Only pending invitations can be revoked');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          status: InvitationStatus.REVOKED,
          revokedAt: new Date(),
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          entityType: 'INVITATION',
          entityId: invitation.id,
          actorId: actor.userId,
          action: ActivityAction.INVITATION_REVOKED,
          metadata: { role: invitation.role },
        },
      });
    });
  }

  async acceptInvitation(dto: AcceptInvitationDto) {
    const tokenHash = sha256Hex(dto.token.trim());
    const email = dto.email.trim().toLowerCase();

    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash },
      include: {
        workspace: true,
        projectAssignments: true,
      },
    });

    if (!invitation) {
      throw new BadRequestException('Invalid invitation token');
    }

    if (invitation.status === InvitationStatus.REVOKED) {
      throw new GoneException('Invitation has been revoked');
    }

    if (invitation.status === InvitationStatus.ACCEPTED) {
      throw new GoneException('Invitation has already been accepted');
    }

    if (
      invitation.status === InvitationStatus.EXPIRED ||
      invitation.expiresAt <= new Date()
    ) {
      if (invitation.status === InvitationStatus.PENDING) {
        await this.prisma.invitation.update({
          where: { id: invitation.id },
          data: { status: InvitationStatus.EXPIRED },
        });
      }
      throw new GoneException('Invitation has expired');
    }

    if (invitation.email.toLowerCase() !== email) {
      throw new BadRequestException(
        'Provided email does not match the invitation',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const refreshToken = generateOpaqueToken();
    const refreshTokenHash = sha256Hex(refreshToken);
    const familyId = randomUUID();
    const refreshTtl =
      this.configService.get<string>('JWT_REFRESH_TTL') ?? '7d';
    const refreshExpiresAt = new Date(Date.now() + parseDurationToMs(refreshTtl));
    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({
        where: {
          id: invitation.id,
          status: InvitationStatus.PENDING,
        },
        data: {
          status: InvitationStatus.ACCEPTED,
          acceptedAt: now,
        },
      });

      if (claimed.count === 0) {
        throw new GoneException('Invitation is no longer available');
      }

      const existingUser = await tx.user.findUnique({
        where: { email },
        include: { workspaceMembership: true },
      });

      if (existingUser?.workspaceMembership) {
        throw new ConflictException(
          'An account with this email already belongs to a workspace',
        );
      }

      const user = existingUser
        ? await tx.user.update({
            where: { id: existingUser.id },
            data: {
              name: dto.name.trim(),
              passwordHash,
              isActive: true,
            },
          })
        : await tx.user.create({
            data: {
              email,
              name: dto.name.trim(),
              passwordHash,
            },
          });

      const workspaceMember = await tx.workspaceMember.create({
        data: {
          workspaceId: invitation.workspaceId,
          userId: user.id,
          role: invitation.role,
          status: MembershipStatus.ACTIVE,
        },
      });

      if (invitation.projectAssignments.length > 0) {
        await tx.projectMember.createMany({
          data: invitation.projectAssignments.map((pa) => ({
            projectId: pa.projectId,
            workspaceMemberId: workspaceMember.id,
            projectRole: pa.projectRole,
            status: MembershipStatus.ACTIVE,
          })),
        });
      }

      await tx.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: refreshTokenHash,
          familyId,
          expiresAt: refreshExpiresAt,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: invitation.workspaceId,
          entityType: 'INVITATION',
          entityId: invitation.id,
          actorId: user.id,
          action: ActivityAction.INVITATION_ACCEPTED,
          metadata: { role: invitation.role },
        },
      });

      return { user, workspaceMember };
    });

    const accessSecret =
      this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const accessTtl = this.configService.get<string>('JWT_ACCESS_TTL') ?? '15m';
    const accessToken = await this.jwtService.signAsync(
      {
        sub: result.user.id,
        workspaceId: invitation.workspaceId,
        role: result.workspaceMember.role,
      },
      { secret: accessSecret, expiresIn: accessTtl },
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        role: result.workspaceMember.role,
      },
      workspace: {
        id: invitation.workspace.id,
        name: invitation.workspace.name,
        slug: invitation.workspace.slug,
      },
    };
  }

  private validateProjectAssignments(
    role: WorkspaceRole,
    assignments: Array<{ projectId: string; projectRole?: ProjectMemberRole }>,
  ): Array<{ projectId: string; projectRole: ProjectMemberRole }> {
    const seen = new Set<string>();
    for (const item of assignments) {
      if (seen.has(item.projectId)) {
        throw new BadRequestException(
          'Duplicate projectId in invitation projectAssignments',
        );
      }
      seen.add(item.projectId);
    }

    if (role === WorkspaceRole.PROJECT_MANAGER) {
      if (assignments.length !== 1) {
        throw new BadRequestException(
          'Project Manager invitations must include exactly one project assignment',
        );
      }
      const single = assignments[0];
      if (
        single.projectRole &&
        single.projectRole !== ProjectMemberRole.MANAGER
      ) {
        throw new BadRequestException(
          'Project Manager invitation projectRole must be MANAGER',
        );
      }
      return [
        {
          projectId: single.projectId,
          projectRole: ProjectMemberRole.MANAGER,
        },
      ];
    }

    for (const item of assignments) {
      if (item.projectRole === ProjectMemberRole.MANAGER) {
        throw new BadRequestException(
          'Only Project Manager invitations can assign MANAGER project role',
        );
      }
    }

    return assignments.map((item) => ({
      projectId: item.projectId,
      projectRole: ProjectMemberRole.MEMBER,
    }));
  }
}
