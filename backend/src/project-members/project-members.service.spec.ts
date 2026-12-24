import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { ProjectMembersService } from './project-members.service';

describe('ProjectMembersService', () => {
  let service: ProjectMembersService;
  let prismaMock: {
    project: { findFirst: jest.Mock };
    projectMember: { findFirst: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };

  const adminActor: CurrentUserContext = {
    userId: 'u-admin',
    email: 'admin@ej.local',
    name: 'Admin',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.ADMIN,
  };

  const pmActor: CurrentUserContext = {
    ...adminActor,
    userId: 'u-pm',
    email: 'pm@ej.local',
    name: 'PM',
    role: WorkspaceRole.PROJECT_MANAGER,
  };

  const memberActor: CurrentUserContext = {
    ...adminActor,
    userId: 'u-mem',
    email: 'mem@ej.local',
    name: 'Member',
    role: WorkspaceRole.MEMBER,
  };

  beforeEach(() => {
    prismaMock = {
      project: { findFirst: jest.fn() },
      projectMember: { findFirst: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn(),
    };
    service = new ProjectMembersService(prismaMock as unknown as PrismaService);
  });

  it('forbids Member from adding or removing project members', async () => {
    await expect(
      service.addProjectMember(memberActor, 'p-1', {
        workspaceMemberId: 'wm-2',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.removeProjectMember(memberActor, 'p-1', 'wm-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('forbids Project Manager from managing members on a project they do not manage', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        project: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'p-2',
            workspaceId: 'ws-1',
            status: ProjectStatus.ACTIVE,
          }),
        },
        projectMember: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      });
    });

    await expect(
      service.addProjectMember(pmActor, 'p-2', {
        workspaceMemberId: 'wm-3',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects assigning an inactive or cross-workspace member', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        project: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'p-1',
            workspaceId: 'ws-1',
            status: ProjectStatus.ACTIVE,
          }),
        },
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-inactive',
            status: MembershipStatus.INACTIVE,
            user: { isActive: false },
          }),
        },
      });
    });

    await expect(
      service.addProjectMember(adminActor, 'p-1', {
        workspaceMemberId: 'wm-inactive',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks assigning a Project Manager as MANAGER on a second active project', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        project: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'p-2',
            workspaceId: 'ws-1',
            status: ProjectStatus.ACTIVE,
          }),
        },
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-pm',
            role: WorkspaceRole.PROJECT_MANAGER,
            status: MembershipStatus.ACTIVE,
            user: { id: 'u-pm', email: 'pm@ej.local', name: 'PM', isActive: true },
          }),
        },
        $queryRaw: jest
          .fn()
          .mockResolvedValue([{ id: 'pm-1', project_id: 'p-1' }]),
      });
    });

    await expect(
      service.addProjectMember(adminActor, 'p-2', {
        workspaceMemberId: 'wm-pm',
        projectRole: ProjectMemberRole.MANAGER,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('reassigns Project Manager and demotes previous MANAGER to MEMBER atomically', async () => {
    const updateMany = jest.fn();
    const upsert = jest.fn().mockResolvedValue({
      id: 'pm-new',
      projectId: 'p-1',
      workspaceMemberId: 'wm-pm-2',
      projectRole: ProjectMemberRole.MANAGER,
      status: MembershipStatus.ACTIVE,
    });

    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        project: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'p-1',
            workspaceId: 'ws-1',
            status: ProjectStatus.ACTIVE,
          }),
        },
        workspaceMember: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'wm-pm-2',
            role: WorkspaceRole.PROJECT_MANAGER,
            status: MembershipStatus.ACTIVE,
            user: { id: 'u-pm-2', email: 'pm2@ej.local', name: 'PM 2', isActive: true },
          }),
        },
        $queryRaw: jest.fn().mockResolvedValue([]),
        projectMember: {
          updateMany,
          upsert,
        },
        activityLog: { create: jest.fn() },
      });
    });

    const res = await service.assignProjectManager(adminActor, 'p-1', {
      workspaceMemberId: 'wm-pm-2',
    });

    expect(res.projectRole).toBe(ProjectMemberRole.MANAGER);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        projectId: 'p-1',
        projectRole: ProjectMemberRole.MANAGER,
        status: MembershipStatus.ACTIVE,
        workspaceMemberId: { not: 'wm-pm-2' },
      },
      data: { projectRole: ProjectMemberRole.MEMBER },
    });
  });
});
