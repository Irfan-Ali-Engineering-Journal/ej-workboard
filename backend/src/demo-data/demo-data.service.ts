import { Injectable } from '@nestjs/common';
import {
  ActivityAction,
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';

export interface DemoLoadSummary {
  loaded: boolean;
  users: number;
  projects: number;
  tasks: number;
  comments: number;
  activityLogs: number;
}

export interface DemoResetSummary {
  deleted: {
    activityLogs: number;
    comments: number;
    tasks: number;
    projectMembers: number;
    projects: number;
    workspaceMembers: number;
    users: number;
  };
}

@Injectable()
export class DemoDataService {
  constructor(private readonly prisma: PrismaService) {}

  async loadDemoData(actor: CurrentUserContext): Promise<DemoLoadSummary> {
    const rawDemoPassword =
      process.env.DEMO_USER_PASSWORD?.trim() ||
      randomBytes(24).toString('base64url');
    const passwordHash = await bcrypt.hash(rawDemoPassword, 10);

    const wsTag = actor.workspaceId.slice(0, 8);
    const pmEmail = `demo.pm.${wsTag}@ejworkboard.local`;
    const devEmail = `demo.dev.${wsTag}@ejworkboard.local`;

    return this.prisma.$transaction(async (tx) => {
      const pmUser = await tx.user.upsert({
        where: { email: pmEmail },
        update: { name: 'Demo PM (Marcus)', isActive: true, isDemo: true },
        create: {
          email: pmEmail,
          name: 'Demo PM (Marcus)',
          passwordHash,
          isActive: true,
          isDemo: true,
        },
      });

      const devUser = await tx.user.upsert({
        where: { email: devEmail },
        update: { name: 'Demo Engineer (Elena)', isActive: true, isDemo: true },
        create: {
          email: devEmail,
          name: 'Demo Engineer (Elena)',
          passwordHash,
          isActive: true,
          isDemo: true,
        },
      });

      const pmMember = await tx.workspaceMember.upsert({
        where: { userId: pmUser.id },
        update: {
          role: WorkspaceRole.PROJECT_MANAGER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          workspaceId: actor.workspaceId,
          userId: pmUser.id,
          role: WorkspaceRole.PROJECT_MANAGER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
      });

      const devMember = await tx.workspaceMember.upsert({
        where: { userId: devUser.id },
        update: {
          role: WorkspaceRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          workspaceId: actor.workspaceId,
          userId: devUser.id,
          role: WorkspaceRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
      });

      const demoApiProject = await tx.project.upsert({
        where: {
          workspaceId_key: {
            workspaceId: actor.workspaceId,
            key: 'DAPI',
          },
        },
        update: {
          name: 'Demo Core API',
          status: ProjectStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          workspaceId: actor.workspaceId,
          key: 'DAPI',
          name: 'Demo Core API',
          description:
            'Deterministic demo project for evaluating Kanban, comments, and RBAC.',
          status: ProjectStatus.ACTIVE,
          createdById: actor.userId,
          isDemo: true,
        },
      });

      const demoWebProject = await tx.project.upsert({
        where: {
          workspaceId_key: {
            workspaceId: actor.workspaceId,
            key: 'DWEB',
          },
        },
        update: {
          name: 'Demo Web Portal',
          status: ProjectStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          workspaceId: actor.workspaceId,
          key: 'DWEB',
          name: 'Demo Web Portal',
          description: 'Deterministic demo frontend workboard project.',
          status: ProjectStatus.ACTIVE,
          createdById: actor.userId,
          isDemo: true,
        },
      });

      // PM manages DAPI (1 active MANAGER assignment) and is MEMBER on DWEB.
      await tx.projectMember.upsert({
        where: {
          projectId_workspaceMemberId: {
            projectId: demoApiProject.id,
            workspaceMemberId: pmMember.id,
          },
        },
        update: {
          projectRole: ProjectMemberRole.MANAGER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          projectId: demoApiProject.id,
          workspaceMemberId: pmMember.id,
          projectRole: ProjectMemberRole.MANAGER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
      });

      await tx.projectMember.upsert({
        where: {
          projectId_workspaceMemberId: {
            projectId: demoWebProject.id,
            workspaceMemberId: pmMember.id,
          },
        },
        update: {
          projectRole: ProjectMemberRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          projectId: demoWebProject.id,
          workspaceMemberId: pmMember.id,
          projectRole: ProjectMemberRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
      });

      await tx.projectMember.upsert({
        where: {
          projectId_workspaceMemberId: {
            projectId: demoApiProject.id,
            workspaceMemberId: devMember.id,
          },
        },
        update: {
          projectRole: ProjectMemberRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
        create: {
          projectId: demoApiProject.id,
          workspaceMemberId: devMember.id,
          projectRole: ProjectMemberRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          isDemo: true,
        },
      });

      const demoTasksSeed = [
        {
          projectId: demoApiProject.id,
          taskNumber: 1,
          title: 'Verify refresh-session rotation reuse detection',
          type: TaskType.FEATURE,
          priority: TaskPriority.CRITICAL,
          status: TaskStatus.IN_PROGRESS,
          position: 100,
          reporterId: pmUser.id,
          assigneeId: devUser.id,
        },
        {
          projectId: demoApiProject.id,
          taskNumber: 2,
          title: 'Audit database indexes for task filter queries',
          type: TaskType.TASK,
          priority: TaskPriority.HIGH,
          status: TaskStatus.TODO,
          position: 100,
          reporterId: pmUser.id,
          assigneeId: devUser.id,
        },
        {
          projectId: demoApiProject.id,
          taskNumber: 3,
          title: 'Fix 410 response on revoked invitation token',
          type: TaskType.BUG,
          priority: TaskPriority.MEDIUM,
          status: TaskStatus.DONE,
          position: 100,
          reporterId: devUser.id,
          assigneeId: pmUser.id,
        },
        {
          projectId: demoWebProject.id,
          taskNumber: 1,
          title: 'Review Kanban column drag-and-drop rollback state',
          type: TaskType.FEATURE,
          priority: TaskPriority.HIGH,
          status: TaskStatus.IN_REVIEW,
          position: 100,
          reporterId: actor.userId,
          assigneeId: pmUser.id,
        },
      ];

      let createdTasksCount = 0;
      let createdCommentsCount = 0;
      let createdActivityCount = 0;

      for (const item of demoTasksSeed) {
        const task = await tx.task.upsert({
          where: {
            projectId_taskNumber: {
              projectId: item.projectId,
              taskNumber: item.taskNumber,
            },
          },
          update: {
            title: item.title,
            isDemo: true,
          },
          create: {
            projectId: item.projectId,
            taskNumber: item.taskNumber,
            title: item.title,
            type: item.type,
            priority: item.priority,
            status: item.status,
            position: item.position,
            reporterId: item.reporterId,
            assigneeId: item.assigneeId,
            isDemo: true,
          },
        });
        createdTasksCount += 1;

        const existingComments = await tx.comment.count({
          where: { taskId: task.id, isDemo: true },
        });
        if (existingComments === 0 && item.taskNumber === 1) {
          await tx.comment.create({
            data: {
              taskId: task.id,
              authorId: pmUser.id,
              body: 'Demo comment: please verify token family revocation on replay.',
              isDemo: true,
            },
          });
          createdCommentsCount += 1;
        }

        const existingActivity = await tx.activityLog.count({
          where: { taskId: task.id, isDemo: true },
        });
        if (existingActivity === 0) {
          await tx.activityLog.create({
            data: {
              workspaceId: actor.workspaceId,
              projectId: item.projectId,
              taskId: task.id,
              entityType: 'TASK',
              entityId: task.id,
              actorId: item.reporterId,
              action: ActivityAction.TASK_CREATED,
              metadata: { title: task.title, status: task.status },
              isDemo: true,
            },
          });
          createdActivityCount += 1;
        }
      }

      return {
        loaded: true,
        users: 2,
        projects: 2,
        tasks: createdTasksCount,
        comments: createdCommentsCount,
        activityLogs: createdActivityCount,
      };
    });
  }

  async resetDemoData(actor: CurrentUserContext): Promise<DemoResetSummary> {
    return this.prisma.$transaction(async (tx) => {
      // Delete strictly in dependency-safe order, targeting ONLY isDemo: true records.
      // Never delete the workspace, the Admin owner, or any real/template-created records.
      const activityLogs = await tx.activityLog.deleteMany({
        where: {
          workspaceId: actor.workspaceId,
          isDemo: true,
        },
      });

      const comments = await tx.comment.deleteMany({
        where: {
          isDemo: true,
          task: {
            project: { workspaceId: actor.workspaceId },
          },
        },
      });

      const tasks = await tx.task.deleteMany({
        where: {
          isDemo: true,
          project: { workspaceId: actor.workspaceId },
        },
      });

      const projectMembers = await tx.projectMember.deleteMany({
        where: {
          isDemo: true,
          project: { workspaceId: actor.workspaceId },
        },
      });

      const projects = await tx.project.deleteMany({
        where: {
          workspaceId: actor.workspaceId,
          isDemo: true,
        },
      });

      const demoMembers = await tx.workspaceMember.findMany({
        where: {
          workspaceId: actor.workspaceId,
          isDemo: true,
          userId: { not: actor.userId },
        },
        select: { id: true, userId: true },
      });

      const demoMemberIds = demoMembers.map((m) => m.id);
      const demoUserIds = demoMembers.map((m) => m.userId);

      const workspaceMembers =
        demoMemberIds.length > 0
          ? await tx.workspaceMember.deleteMany({
              where: {
                id: { in: demoMemberIds },
                isDemo: true,
              },
            })
          : { count: 0 };

      const users =
        demoUserIds.length > 0
          ? await tx.user.deleteMany({
              where: {
                id: { in: demoUserIds, not: actor.userId },
                isDemo: true,
              },
            })
          : { count: 0 };

      return {
        deleted: {
          activityLogs: activityLogs.count,
          comments: comments.count,
          tasks: tasks.count,
          projectMembers: projectMembers.count,
          projects: projects.count,
          workspaceMembers: workspaceMembers.count,
          users: users.count,
        },
      };
    });
  }
}
