import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateProfileDto } from './dto/users.dto';

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  getProfile(actor: CurrentUserContext) {
    return {
      id: actor.userId,
      email: actor.email,
      name: actor.name,
      initials: computeInitials(actor.name),
      role: actor.role,
      workspace: {
        id: actor.workspaceId,
        name: actor.workspaceName,
        slug: actor.workspaceSlug,
      },
    };
  }

  async updateProfile(actor: CurrentUserContext, dto: UpdateProfileDto) {
    const existing = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { id: actor.userId },
      data: { name: dto.name.trim() },
      select: { id: true, email: true, name: true },
    });

    return {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      initials: computeInitials(updated.name),
      role: actor.role,
      workspace: {
        id: actor.workspaceId,
        name: actor.workspaceName,
        slug: actor.workspaceSlug,
      },
    };
  }
}
