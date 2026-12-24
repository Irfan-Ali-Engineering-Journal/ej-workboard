import { ForbiddenException } from '@nestjs/common';
import {
  ActivityAction,
  ProjectMemberRole,
  ProjectStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { CommentsService } from './comments.service';

describe('CommentsService', () => {
  let service: CommentsService;
  let prismaMock: {
    task: { findFirst: jest.Mock };
    projectMember: { findFirst: jest.Mock };
    comment: { findFirst: jest.Mock; findMany: jest.Mock; count: jest.Mock; delete: jest.Mock };
    $transaction: jest.Mock;
  };

  const memberActor: CurrentUserContext = {
    userId: 'u-mem',
    email: 'mem@ej.local',
    name: 'Member',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.MEMBER,
  };

  beforeEach(() => {
    prismaMock = {
      task: { findFirst: jest.fn() },
      projectMember: { findFirst: jest.fn() },
      comment: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    service = new CommentsService(prismaMock as unknown as PrismaService);
  });

  it('creates comment and COMMENT_ADDED activity log in the same transaction', async () => {
    const activityCreate = jest.fn();
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        task: {
          findFirst: jest.fn().mockResolvedValue({
            id: 't-1',
            projectId: 'p-1',
            project: { id: 'p-1', status: ProjectStatus.ACTIVE },
          }),
        },
        projectMember: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
        },
        comment: {
          create: jest.fn().mockResolvedValue({
            id: 'c-1',
            taskId: 't-1',
            authorId: 'u-mem',
            body: 'Looks good',
            author: { id: 'u-mem', name: 'Member', email: 'mem@ej.local' },
          }),
        },
        activityLog: { create: activityCreate },
      });
    });

    const comment = await service.createComment(memberActor, 't-1', {
      body: 'Looks good',
    });

    expect(comment.id).toBe('c-1');
    expect(activityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: ActivityAction.COMMENT_ADDED,
          taskId: 't-1',
          entityId: 'c-1',
        }),
      }),
    );
  });

  it('rejects comment creation when Member does not belong to the project', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        task: {
          findFirst: jest.fn().mockResolvedValue({
            id: 't-1',
            projectId: 'p-1',
            project: { id: 'p-1', status: ProjectStatus.ACTIVE },
          }),
        },
        projectMember: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      });
    });

    await expect(
      service.createComment(memberActor, 't-1', { body: 'Unauthorized' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('propagates transaction failure when activity logging fails', async () => {
    prismaMock.$transaction.mockImplementation(async (cb) => {
      return cb({
        task: {
          findFirst: jest.fn().mockResolvedValue({
            id: 't-1',
            projectId: 'p-1',
            project: { id: 'p-1', status: ProjectStatus.ACTIVE },
          }),
        },
        projectMember: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ projectRole: ProjectMemberRole.MEMBER }),
        },
        comment: {
          create: jest.fn().mockResolvedValue({ id: 'c-1' }),
        },
        activityLog: {
          create: jest.fn().mockRejectedValue(new Error('DB write failed')),
        },
      });
    });

    await expect(
      service.createComment(memberActor, 't-1', { body: 'Rollback test' }),
    ).rejects.toThrow('DB write failed');
  });

  it('forbids deleting another user comment', async () => {
    prismaMock.comment.findFirst.mockResolvedValue({
      id: 'c-other',
      authorId: 'u-other',
      task: { projectId: 'p-1' },
    });
    prismaMock.projectMember.findFirst.mockResolvedValue({
      projectRole: ProjectMemberRole.MEMBER,
    });

    await expect(
      service.deleteComment(memberActor, 'c-other'),
    ).rejects.toThrow(ForbiddenException);
  });
});
