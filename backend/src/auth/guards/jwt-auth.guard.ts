import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MembershipStatus } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CurrentUserContext,
  JwtAccessPayload,
} from '../types/auth-context';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: CurrentUserContext }>();

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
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
      throw new UnauthorizedException('Invalid or inactive session');
    }

    request.user = {
      userId: user.id,
      email: user.email,
      name: user.name,
      workspaceId: user.workspaceMembership.workspaceId,
      workspaceName: user.workspaceMembership.workspace.name,
      workspaceSlug: user.workspaceMembership.workspace.slug,
      role: user.workspaceMembership.role,
    };

    return true;
  }
}
