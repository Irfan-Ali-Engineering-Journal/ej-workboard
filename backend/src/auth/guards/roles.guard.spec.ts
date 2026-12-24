import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspaceRole } from '@prisma/client';
import { RolesGuard } from './roles.guard';

function makeContext(user?: { role: WorkspaceRole }): ExecutionContext {
  return {
    getHandler: () => jest.fn(),
    getClass: () => jest.fn(),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('throws 401 Unauthorized when user context is missing', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([WorkspaceRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(makeContext(undefined))).toThrow(
      UnauthorizedException,
    );
  });

  it('throws 403 Forbidden when Member or PM attempts Admin-only operation', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([WorkspaceRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(makeContext({ role: WorkspaceRole.MEMBER })),
    ).toThrow(ForbiddenException);

    expect(() =>
      guard.canActivate(makeContext({ role: WorkspaceRole.PROJECT_MANAGER })),
    ).toThrow(ForbiddenException);
  });

  it('allows Admin when ADMIN role is required', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([WorkspaceRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(
      guard.canActivate(makeContext({ role: WorkspaceRole.ADMIN })),
    ).toBe(true);
  });
});
