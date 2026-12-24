import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MembershipStatus, WorkspaceRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { sha256Hex } from '../common/utils/crypto.util';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;

  const mockConfig = {
    getOrThrow: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_SECRET') {
        return 'test-access-secret-minimum-32-characters-long';
      }
      return 'test-refresh-secret-minimum-32-characters-long';
    }),
    get: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_TTL') return '15m';
      if (key === 'JWT_REFRESH_TTL') return '7d';
      return undefined;
    }),
  } as unknown as ConfigService;

  let prismaMock: {
    user: { findUnique: jest.Mock; update: jest.Mock };
    refreshSession: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    jwtService = new JwtService({});
    prismaMock = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      refreshSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    service = new AuthService(
      prismaMock as unknown as PrismaService,
      jwtService,
      mockConfig,
    );
  });

  describe('register', () => {
    it('atomically creates user, workspace, Admin membership, and hashed refresh session', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      let capturedTokenHash = '';
      prismaMock.$transaction.mockImplementation(async (cb) => {
        const tx = {
          user: {
            create: jest.fn().mockResolvedValue({
              id: 'u-1',
              email: 'aisha@ej.local',
              name: 'Aisha Khan',
            }),
          },
          workspace: {
            create: jest.fn().mockResolvedValue({
              id: 'ws-1',
              name: 'Northstar',
              slug: 'northstar-1234',
            }),
          },
          workspaceMember: {
            create: jest.fn().mockResolvedValue({
              id: 'wm-1',
              workspaceId: 'ws-1',
              userId: 'u-1',
              role: WorkspaceRole.ADMIN,
              status: MembershipStatus.ACTIVE,
            }),
          },
          refreshSession: {
            create: jest.fn().mockImplementation(async ({ data }) => {
              capturedTokenHash = data.tokenHash;
              return { id: 'rs-1', ...data };
            }),
          },
        };
        return cb(tx);
      });

      const result = await service.register({
        name: 'Aisha Khan',
        email: 'Aisha@ej.local',
        password: 'StrongPassword123!',
        workspaceName: 'Northstar',
      });

      expect(result.user.role).toBe(WorkspaceRole.ADMIN);
      expect(result.user.email).toBe('aisha@ej.local');
      expect(result.workspace.name).toBe('Northstar');
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      // Raw refresh token must not equal stored hash
      expect(capturedTokenHash).toBe(sha256Hex(result.refreshToken));
      expect(capturedTokenHash).not.toBe(result.refreshToken);
    });

    it('rejects duplicate email registration with ConflictException', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u-existing' });

      await expect(
        service.register({
          name: 'Aisha Khan',
          email: 'aisha@ej.local',
          password: 'StrongPassword123!',
          workspaceName: 'Northstar',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('returns tokens and workspace context for valid credentials', async () => {
      const passwordHash = await bcrypt.hash('StrongPassword123!', 4);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-1',
        email: 'aisha@ej.local',
        name: 'Aisha Khan',
        passwordHash,
        isActive: true,
        workspaceMembership: {
          workspaceId: 'ws-1',
          role: WorkspaceRole.ADMIN,
          status: MembershipStatus.ACTIVE,
          workspace: { id: 'ws-1', name: 'Northstar', slug: 'northstar-1' },
        },
      });
      prismaMock.refreshSession.create.mockResolvedValue({ id: 'rs-1' });

      const result = await service.login({
        email: 'aisha@ej.local',
        password: 'StrongPassword123!',
      });

      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.user.role).toBe(WorkspaceRole.ADMIN);
    });

    it('throws generic UnauthorizedException for invalid credentials', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'missing@ej.local',
          password: 'wrong',
        }),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
    });
  });

  describe('refresh', () => {
    it('rotates refresh token and revokes the previous session', async () => {
      const rawToken = 'raw-refresh-token-1';
      const tokenHash = sha256Hex(rawToken);
      const txUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
      const txCreate = jest.fn();

      prismaMock.refreshSession.findUnique.mockResolvedValue({
        id: 'rs-1',
        userId: 'u-1',
        tokenHash,
        familyId: 'fam-1',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        user: {
          isActive: true,
          workspaceMembership: {
            workspaceId: 'ws-1',
            role: WorkspaceRole.ADMIN,
            status: MembershipStatus.ACTIVE,
          },
        },
      });

      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          refreshSession: { updateMany: txUpdateMany, create: txCreate },
        });
      });

      const rotated = await service.refresh({ refreshToken: rawToken });

      expect(rotated.accessToken).toBeTruthy();
      expect(rotated.refreshToken).not.toBe(rawToken);
      expect(txUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'rs-1', revokedAt: null },
        }),
      );
      expect(txCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            familyId: 'fam-1',
            tokenHash: sha256Hex(rotated.refreshToken),
          }),
        }),
      );
    });

    it('revokes entire token family on refresh token reuse', async () => {
      prismaMock.refreshSession.findUnique.mockResolvedValue({
        id: 'rs-1',
        userId: 'u-1',
        tokenHash: sha256Hex('reused-token'),
        familyId: 'fam-1',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: new Date(Date.now() - 10_000),
        user: { isActive: true, workspaceMembership: null },
      });

      await expect(
        service.refresh({ refreshToken: 'reused-token' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(prismaMock.refreshSession.updateMany).toHaveBeenCalledWith({
        where: { familyId: 'fam-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('revokes entire token family on concurrent refresh race (count === 0)', async () => {
      const txUpdateMany = jest
        .fn()
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValueOnce({ count: 1 });

      prismaMock.refreshSession.findUnique.mockResolvedValue({
        id: 'rs-1',
        userId: 'u-1',
        tokenHash: sha256Hex('race-token'),
        familyId: 'fam-race',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        user: {
          isActive: true,
          workspaceMembership: {
            workspaceId: 'ws-1',
            role: WorkspaceRole.ADMIN,
            status: MembershipStatus.ACTIVE,
          },
        },
      });

      prismaMock.$transaction.mockImplementation(async (cb) => {
        return cb({
          refreshSession: { updateMany: txUpdateMany, create: jest.fn() },
        });
      });

      await expect(
        service.refresh({ refreshToken: 'race-token' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(txUpdateMany).toHaveBeenNthCalledWith(2, {
        where: { familyId: 'fam-race', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('logout', () => {
    it('revokes the current refresh session by token hash', async () => {
      await service.logout('u-1', { refreshToken: 'active-token' });

      expect(prismaMock.refreshSession.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'u-1',
          tokenHash: sha256Hex('active-token'),
          revokedAt: null,
        },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('changePassword', () => {
    it('rejects incorrect current password', async () => {
      const passwordHash = await bcrypt.hash('OldPassword123!', 4);
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-1',
        isActive: true,
        passwordHash,
      });

      await expect(
        service.changePassword('u-1', {
          currentPassword: 'WrongPassword!',
          newPassword: 'NewPassword123!',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
