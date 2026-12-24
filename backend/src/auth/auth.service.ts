import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MembershipStatus, WorkspaceRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import {
  generateOpaqueToken,
  parseDurationToMs,
  sha256Hex,
} from '../common/utils/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ChangePasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './dto/auth.dto';
import type {
  CurrentUserContext,
  JwtAccessPayload,
} from './types/auth-context';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const slug = this.buildWorkspaceSlug(dto.workspaceName);
    const refreshToken = generateOpaqueToken();
    const refreshTokenHash = sha256Hex(refreshToken);
    const familyId = randomUUID();
    const refreshExpiresAt = this.getRefreshExpiryDate();

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash,
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: dto.workspaceName.trim(),
          slug,
        },
      });

      const membership = await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: WorkspaceRole.ADMIN,
          status: MembershipStatus.ACTIVE,
        },
      });

      await tx.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: refreshTokenHash,
          familyId,
          expiresAt: refreshExpiresAt,
        },
      });

      return { user, workspace, membership };
    });

    const accessToken = await this.signAccessToken({
      sub: result.user.id,
      workspaceId: result.workspace.id,
      role: result.membership.role,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        role: result.membership.role,
      },
      workspace: {
        id: result.workspace.id,
        name: result.workspace.name,
        slug: result.workspace.slug,
      },
    };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        workspaceMembership: {
          include: { workspace: true },
        },
      },
    });

    if (
      !user ||
      !user.isActive ||
      !user.workspaceMembership ||
      user.workspaceMembership.status !== MembershipStatus.ACTIVE
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const refreshToken = generateOpaqueToken();
    const refreshTokenHash = sha256Hex(refreshToken);
    const familyId = randomUUID();

    await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: refreshTokenHash,
        familyId,
        expiresAt: this.getRefreshExpiryDate(),
      },
    });

    const accessToken = await this.signAccessToken({
      sub: user.id,
      workspaceId: user.workspaceMembership.workspaceId,
      role: user.workspaceMembership.role,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.workspaceMembership.role,
      },
      workspace: {
        id: user.workspaceMembership.workspace.id,
        name: user.workspaceMembership.workspace.name,
        slug: user.workspaceMembership.workspace.slug,
      },
    };
  }

  async refresh(dto: RefreshTokenDto) {
    const presentedHash = sha256Hex(dto.refreshToken);
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: presentedHash },
      include: {
        user: {
          include: {
            workspaceMembership: true,
          },
        },
      },
    });

    if (!session || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh session');
    }

    // Reuse detection: if a revoked token is presented again, revoke the entire token family.
    if (session.revokedAt !== null) {
      await this.prisma.refreshSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh session has been revoked');
    }

    const membership = session.user.workspaceMembership;
    if (
      !session.user.isActive ||
      !membership ||
      membership.status !== MembershipStatus.ACTIVE
    ) {
      throw new UnauthorizedException('Account or membership is inactive');
    }

    const nextRefreshToken = generateOpaqueToken();
    const nextRefreshHash = sha256Hex(nextRefreshToken);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });

      if (revoked.count === 0) {
        await tx.refreshSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        throw new UnauthorizedException('Refresh session has been revoked');
      }

      await tx.refreshSession.create({
        data: {
          userId: session.userId,
          tokenHash: nextRefreshHash,
          familyId: session.familyId,
          expiresAt: this.getRefreshExpiryDate(),
        },
      });
    });

    const accessToken = await this.signAccessToken({
      sub: session.userId,
      workspaceId: membership.workspaceId,
      role: membership.role,
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
    };
  }

  async logout(userId: string, dto: RefreshTokenDto): Promise<void> {
    const tokenHash = sha256Hex(dto.refreshToken);
    await this.prisma.refreshSession.updateMany({
      where: {
        userId,
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  getMe(currentUser: CurrentUserContext) {
    return {
      user: {
        id: currentUser.userId,
        email: currentUser.email,
        name: currentUser.name,
        role: currentUser.role,
      },
      workspace: {
        id: currentUser.workspaceId,
        name: currentUser.workspaceName,
        slug: currentUser.workspaceSlug,
      },
    };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid session');
    }

    const currentValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!currentValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });

      await tx.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    return { message: 'Password updated successfully' };
  }

  private async signAccessToken(payload: JwtAccessPayload): Promise<string> {
    const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const expiresIn = this.configService.get<string>('JWT_ACCESS_TTL') ?? '15m';
    return this.jwtService.signAsync(payload, { secret, expiresIn });
  }

  private getRefreshExpiryDate(): Date {
    const ttl = this.configService.get<string>('JWT_REFRESH_TTL') ?? '7d';
    return new Date(Date.now() + parseDurationToMs(ttl));
  }

  private buildWorkspaceSlug(workspaceName: string): string {
    const base = workspaceName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    const suffix = randomUUID().slice(0, 8);
    return `${base || 'workspace'}-${suffix}`;
  }
}
