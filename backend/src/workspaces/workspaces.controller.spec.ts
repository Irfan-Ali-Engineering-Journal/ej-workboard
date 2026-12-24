import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspaceRole } from '@prisma/client';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { PrismaService } from '../prisma/prisma.service';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

describe('WorkspacesController & WorkspacesService', () => {
  it('enforces ADMIN-only metadata on WorkspacesController', () => {
    const reflector = new Reflector();
    const roles = reflector.getAllAndOverride<WorkspaceRole[]>(ROLES_KEY, [
      WorkspacesController.prototype.updateCurrent,
      WorkspacesController,
    ]);
    expect(roles).toEqual([WorkspaceRole.ADMIN]);

    const guard = new RolesGuard(reflector);
    const makeCtx = (role: WorkspaceRole) =>
      ({
        getHandler: () => WorkspacesController.prototype.updateCurrent,
        getClass: () => WorkspacesController,
        switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(makeCtx(WorkspaceRole.PROJECT_MANAGER))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(makeCtx(WorkspaceRole.MEMBER))).toThrow(
      ForbiddenException,
    );
    expect(guard.canActivate(makeCtx(WorkspaceRole.ADMIN))).toBe(true);
  });

  it('updates workspace name via WorkspacesService', async () => {
    const prismaMock = {
      workspace: {
        findUnique: jest.fn().mockResolvedValue({ id: 'ws-1' }),
        update: jest.fn().mockResolvedValue({
          id: 'ws-1',
          name: 'Updated Org',
          slug: 'northstar',
        }),
      },
    } as unknown as PrismaService;

    const service = new WorkspacesService(prismaMock);
    const updated = await service.updateCurrentWorkspace('ws-1', {
      name: '  Updated Org ',
    });
    expect(updated.name).toBe('Updated Org');
  });
});
