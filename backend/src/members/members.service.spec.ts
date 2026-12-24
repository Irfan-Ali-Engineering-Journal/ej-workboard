import { ConflictException } from '@nestjs/common';
import {
  MembershipStatus,
  ProjectMemberRole,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { MembersService } from './members.service';

describe('MembersService', () => {
  let service: MembersService;
  let prismaMock: { $transaction: jest.Mock };

  const adminActor: CurrentUserContext = {
    userId: 'u-admin',
    email: 'admin@ej.local',
    name: 'Admin',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.ADMIN,
  };

  beforeEach(() => {
    prismaMock = { $transaction: jest.fn() };
    service = new MembersService(prismaMock as unknown as PrismaService);
  });

  it('prevents demoting the last active Admin', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-admin',
            workspaceId: 'ws-1',
            userId: 'u-admin',
            role: WorkspaceRole.ADMIN,
            status: MembershipStatus.ACTIVE,
            user: { id: 'u-admin', email: 'admin@ej.local', name: 'Admin', isActive: true },
          }),
        },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'wm-admin' }]),
      });
    });

    await expect(
      service.updateMemberRole(adminActor, 'wm-admin', {
        role: WorkspaceRole.MEMBER,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents removing the last active Admin', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-admin',
            workspaceId: 'ws-1',
            userId: 'u-admin',
            role: WorkspaceRole.ADMIN,
            status: MembershipStatus.ACTIVE,
          }),
        },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'wm-admin' }]),
      });
    });

    await expect(
      service.removeMember(adminActor, 'wm-admin'),
    ).rejects.toThrow(ConflictException);
  });

  it('demotes PM active MANAGER project memberships when role changes to MEMBER', async () => {
    const projectMemberUpdateMany = jest.fn();
    const memberUpdate = jest.fn().mockResolvedValue({
      id: 'wm-pm',
      workspaceId: 'ws-1',
      userId: 'u-pm',
      role: WorkspaceRole.MEMBER,
      status: MembershipStatus.ACTIVE,
    });

    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-pm',
            workspaceId: 'ws-1',
            userId: 'u-pm',
            role: WorkspaceRole.PROJECT_MANAGER,
            status: MembershipStatus.ACTIVE,
            user: { id: 'u-pm', email: 'pm@ej.local', name: 'PM', isActive: true },
          }),
          update: memberUpdate,
        },
        projectMember: { updateMany: projectMemberUpdateMany },
        activityLog: { create: jest.fn() },
      });
    });

    const res = await service.updateMemberRole(adminActor, 'wm-pm', {
      role: WorkspaceRole.MEMBER,
    });

    expect(res.role).toBe(WorkspaceRole.MEMBER);
    expect(projectMemberUpdateMany).toHaveBeenCalledWith({
      where: {
        workspaceMemberId: 'wm-pm',
        projectRole: ProjectMemberRole.MANAGER,
        status: MembershipStatus.ACTIVE,
      },
      data: { projectRole: ProjectMemberRole.MEMBER },
    });
  });

  it('deactivates non-last member, their project memberships, and active refresh sessions', async () => {
    const wmUpdate = jest.fn();
    const pmUpdateMany = jest.fn();
    const userUpdate = jest.fn();
    const sessionUpdateMany = jest.fn();

    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-mem',
            workspaceId: 'ws-1',
            userId: 'u-mem',
            role: WorkspaceRole.MEMBER,
            status: MembershipStatus.ACTIVE,
          }),
          update: wmUpdate,
        },
        projectMember: { updateMany: pmUpdateMany },
        user: { update: userUpdate },
        refreshSession: { updateMany: sessionUpdateMany },
        activityLog: { create: jest.fn() },
      });
    });

    await service.removeMember(adminActor, 'wm-mem');

    expect(wmUpdate).toHaveBeenCalledWith({
      where: { id: 'wm-mem' },
      data: { status: MembershipStatus.INACTIVE },
    });
    expect(pmUpdateMany).toHaveBeenCalled();
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'u-mem' },
      data: { isActive: false },
    });
    expect(sessionUpdateMany).toHaveBeenCalled();
  });
});
