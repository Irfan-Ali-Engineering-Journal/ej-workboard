import {
  BadRequestException,
  GoneException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  InvitationStatus,
  MembershipStatus,
  ProjectMemberRole,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { sha256Hex } from '../common/utils/crypto.util';
import type { PrismaService } from '../prisma/prisma.service';
import { InvitationsService } from './invitations.service';

describe('InvitationsService', () => {
  let service: InvitationsService;
  let jwtService: JwtService;

  const adminActor: CurrentUserContext = {
    userId: 'u-admin',
    email: 'admin@ej.local',
    name: 'Admin',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.ADMIN,
  };

  const mockConfig = {
    getOrThrow: jest.fn(() => 'test-access-secret-minimum-32-characters-long'),
    get: jest.fn((key: string) => {
      if (key === 'INVITATION_TTL_HOURS') return 72;
      if (key === 'FRONTEND_URL') return 'http://localhost:3000';
      if (key === 'JWT_ACCESS_TTL') return '15m';
      if (key === 'JWT_REFRESH_TTL') return '7d';
      return undefined;
    }),
  } as unknown as ConfigService;

  let prismaMock: {
    workspaceMember: { findFirst: jest.Mock };
    invitation: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    project: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    jwtService = new JwtService({});
    prismaMock = {
      workspaceMember: { findFirst: jest.fn().mockResolvedValue(null) },
      invitation: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      project: { findMany: jest.fn() },
      $transaction: jest.fn(),
    };

    service = new InvitationsService(
      prismaMock as unknown as PrismaService,
      mockConfig,
      jwtService,
    );
  });

  describe('createInvitation', () => {
    it('rejects Project Manager invitation without exactly one project assignment', async () => {
      await expect(
        service.createInvitation(adminActor, {
          email: 'pm@ej.local',
          role: WorkspaceRole.PROJECT_MANAGER,
          projectAssignments: [],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createInvitation(adminActor, {
          email: 'pm@ej.local',
          role: WorkspaceRole.PROJECT_MANAGER,
          projectAssignments: [
            { projectId: 'p-1' },
            { projectId: 'p-2' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects Member invitation with MANAGER projectRole', async () => {
      await expect(
        service.createInvitation(adminActor, {
          email: 'mem@ej.local',
          role: WorkspaceRole.MEMBER,
          projectAssignments: [
            { projectId: 'p-1', projectRole: ProjectMemberRole.MANAGER },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('stores only tokenHash and returns raw inviteUrl once', async () => {
      prismaMock.project.findMany.mockResolvedValue([{ id: 'p-1' }]);
      let storedHash = '';

      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          invitation: {
            create: jest.fn().mockImplementation(async ({ data }) => {
              storedHash = data.tokenHash;
              return {
                id: 'inv-1',
                email: data.email,
                role: data.role,
                status: data.status,
                expiresAt: data.expiresAt,
                projectAssignments: [
                  {
                    projectRole: ProjectMemberRole.MANAGER,
                    project: { id: 'p-1', key: 'CORE', name: 'Core API' },
                  },
                ],
              };
            }),
          },
          activityLog: { create: jest.fn() },
        });
      });

      const res = await service.createInvitation(adminActor, {
        email: 'PM@ej.local',
        role: WorkspaceRole.PROJECT_MANAGER,
        projectAssignments: [{ projectId: 'p-1' }],
      });

      const rawToken = res.inviteUrl.split('/invite/')[1];
      expect(rawToken).toBeTruthy();
      expect(storedHash).toBe(sha256Hex(rawToken));
      expect(storedHash).not.toBe(rawToken);
    });
  });

  describe('acceptInvitation', () => {
    it('rejects invalid, revoked, expired, and reused tokens', async () => {
      prismaMock.invitation.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.acceptInvitation({
          token: 'bad-token',
          name: 'User',
          email: 'u@ej.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(BadRequestException);

      prismaMock.invitation.findUnique.mockResolvedValueOnce({
        id: 'inv-rev',
        status: InvitationStatus.REVOKED,
        expiresAt: new Date(Date.now() + 60_000),
      });
      await expect(
        service.acceptInvitation({
          token: 'rev-token',
          name: 'User',
          email: 'u@ej.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(GoneException);

      prismaMock.invitation.findUnique.mockResolvedValueOnce({
        id: 'inv-used',
        status: InvitationStatus.ACCEPTED,
        expiresAt: new Date(Date.now() + 60_000),
      });
      await expect(
        service.acceptInvitation({
          token: 'used-token',
          name: 'User',
          email: 'u@ej.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(GoneException);

      prismaMock.invitation.findUnique.mockResolvedValueOnce({
        id: 'inv-exp',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() - 60_000),
      });
      await expect(
        service.acceptInvitation({
          token: 'exp-token',
          name: 'User',
          email: 'u@ej.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(GoneException);
    });

    it('rejects email mismatch on acceptance', async () => {
      prismaMock.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        email: 'expected@ej.local',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(
        service.acceptInvitation({
          token: 'valid-token',
          name: 'User',
          email: 'other@ej.local',
          password: 'Password123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('atomically creates user, workspace membership, project membership, and session', async () => {
      const txProjectMemberCreateMany = jest.fn();
      prismaMock.invitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        workspaceId: 'ws-1',
        email: 'newpm@ej.local',
        role: WorkspaceRole.PROJECT_MANAGER,
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
        workspace: { id: 'ws-1', name: 'Northstar', slug: 'northstar' },
        projectAssignments: [
          { projectId: 'p-1', projectRole: ProjectMemberRole.MANAGER },
        ],
      });

      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          invitation: {
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          user: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
              id: 'u-2',
              email: 'newpm@ej.local',
              name: 'Marcus Chen',
            }),
          },
          workspaceMember: {
            create: jest.fn().mockResolvedValue({
              id: 'wm-2',
              role: WorkspaceRole.PROJECT_MANAGER,
              status: MembershipStatus.ACTIVE,
            }),
          },
          projectMember: {
            createMany: txProjectMemberCreateMany,
          },
          refreshSession: {
            create: jest.fn(),
          },
          activityLog: { create: jest.fn() },
        });
      });

      const res = await service.acceptInvitation({
        token: 'valid-token',
        name: 'Marcus Chen',
        email: 'newpm@ej.local',
        password: 'Password123!',
      });

      expect(res.user.role).toBe(WorkspaceRole.PROJECT_MANAGER);
      expect(res.accessToken).toBeTruthy();
      expect(res.refreshToken).toBeTruthy();
      expect(txProjectMemberCreateMany).toHaveBeenCalledWith({
        data: [
          {
            projectId: 'p-1',
            workspaceMemberId: 'wm-2',
            projectRole: ProjectMemberRole.MANAGER,
            status: MembershipStatus.ACTIVE,
          },
        ],
      });
    });
  });
});
