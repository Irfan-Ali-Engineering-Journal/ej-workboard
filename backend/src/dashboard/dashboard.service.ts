import { Injectable } from '@nestjs/common';
import {
  InvitationStatus,
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  TaskStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(actor: CurrentUserContext) {
    const now = new Date();

    if (actor.role === WorkspaceRole.ADMIN) {
      return this.getAdminDashboard(actor.workspaceId, now);
    }

    if (actor.role === WorkspaceRole.PROJECT_MANAGER) {
      return this.getPmDashboard(actor, now);
    }

    return this.getMemberDashboard(actor, now);
  }

  private async getAdminDashboard(workspaceId: string, now: Date) {
    const [projects, activeMembers, pendingInvitations, openTasks, activity] =
      await Promise.all([
        this.prisma.project.findMany({
          where: { workspaceId, status: ProjectStatus.ACTIVE },
          orderBy: { updatedAt: 'desc' },
          include: {
            tasks: { select: { status: true } },
          },
        }),
        this.prisma.workspaceMember.count({
          where: { workspaceId, status: MembershipStatus.ACTIVE },
        }),
        this.prisma.invitation.count({
          where: {
            workspaceId,
            status: InvitationStatus.PENDING,
            expiresAt: { gt: now },
          },
        }),
        this.prisma.task.findMany({
          where: {
            project: { workspaceId, status: ProjectStatus.ACTIVE },
            status: { not: TaskStatus.DONE },
          },
          orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
          take: 30,
          include: {
            project: { select: { id: true, key: true, name: true } },
            reporter: { select: { id: true, name: true, email: true } },
            assignee: { select: { id: true, name: true, email: true } },
          },
        }),
        this.prisma.activityLog.findMany({
          where: { workspaceId },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            actor: { select: { id: true, name: true, email: true } },
            task: {
              select: {
                id: true,
                taskNumber: true,
                title: true,
                project: { select: { key: true } },
              },
            },
          },
        }),
      ]);

    const totalTasks = projects.reduce((s, p) => s + p.tasks.length, 0);
    const overdueTasks = openTasks.filter(
      (t) => t.dueDate !== null && t.dueDate < now,
    );
    const upcomingDueTasks = openTasks.filter(
      (t) => t.dueDate !== null && t.dueDate >= now,
    );

    return {
      role: WorkspaceRole.ADMIN,
      stats: [
        {
          label: 'Active Projects',
          value: projects.length,
          helper: 'Workspace total',
        },
        {
          label: 'Total Tasks',
          value: totalTasks,
          helper: `${overdueTasks.length} overdue`,
        },
        {
          label: 'Active Members',
          value: activeMembers,
          helper: 'Workspace members',
        },
        {
          label: 'Pending Invites',
          value: pendingInvitations,
          helper: 'Single-use links',
        },
      ],
      projects: projects.map((p) => this.formatProjectProgress(p)),
      overdueTasks: overdueTasks.map((t) => this.formatTask(t)),
      upcomingDueTasks: upcomingDueTasks.map((t) => this.formatTask(t)),
      recentActivity: activity.map((a) => this.formatActivity(a)),
    };
  }

  private async getPmDashboard(actor: CurrentUserContext, now: Date) {
    // Strictly scoped to the Project Manager's single active managed project.
    const managedMembership = await this.prisma.projectMember.findFirst({
      where: {
        projectRole: ProjectMemberRole.MANAGER,
        status: MembershipStatus.ACTIVE,
        workspaceMember: {
          userId: actor.userId,
          workspaceId: actor.workspaceId,
          status: MembershipStatus.ACTIVE,
        },
        project: {
          workspaceId: actor.workspaceId,
          status: ProjectStatus.ACTIVE,
        },
      },
      include: {
        project: {
          include: {
            tasks: { select: { status: true } },
          },
        },
      },
    });

    if (!managedMembership) {
      return {
        role: WorkspaceRole.PROJECT_MANAGER,
        stats: [
          { label: 'Managed Project', value: 0, helper: 'No active project' },
          { label: 'Open Tasks', value: 0, helper: '0 overdue' },
          { label: 'In Review', value: 0, helper: 'Awaiting sign-off' },
          { label: 'Completed', value: 0, helper: 'Marked Done' },
        ],
        projects: [],
        overdueTasks: [],
        upcomingDueTasks: [],
        recentActivity: [],
      };
    }

    const project = managedMembership.project;
    const [openTasks, activity] = await Promise.all([
      this.prisma.task.findMany({
        where: {
          projectId: project.id,
          status: { not: TaskStatus.DONE },
        },
        orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
        take: 30,
        include: {
          project: { select: { id: true, key: true, name: true } },
          reporter: { select: { id: true, name: true, email: true } },
          assignee: { select: { id: true, name: true, email: true } },
        },
      }),
      this.prisma.activityLog.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          actor: { select: { id: true, name: true, email: true } },
          task: {
            select: {
              id: true,
              taskNumber: true,
              title: true,
              project: { select: { key: true } },
            },
          },
        },
      }),
    ]);

    const overdueTasks = openTasks.filter(
      (t) => t.dueDate !== null && t.dueDate < now,
    );
    const upcomingDueTasks = openTasks.filter(
      (t) => t.dueDate !== null && t.dueDate >= now,
    );
    const inReview = project.tasks.filter(
      (t) => t.status === TaskStatus.IN_REVIEW,
    ).length;
    const done = project.tasks.filter(
      (t) => t.status === TaskStatus.DONE,
    ).length;

    return {
      role: WorkspaceRole.PROJECT_MANAGER,
      stats: [
        { label: 'Managed Project', value: 1, helper: project.key },
        {
          label: 'Open Tasks',
          value: openTasks.length,
          helper: `${overdueTasks.length} overdue`,
        },
        { label: 'In Review', value: inReview, helper: 'Awaiting sign-off' },
        { label: 'Completed', value: done, helper: 'Marked Done' },
      ],
      projects: [this.formatProjectProgress(project)],
      overdueTasks: overdueTasks.map((t) => this.formatTask(t)),
      upcomingDueTasks: upcomingDueTasks.map((t) => this.formatTask(t)),
      recentActivity: activity.map((a) => this.formatActivity(a)),
    };
  }

  private async getMemberDashboard(actor: CurrentUserContext, now: Date) {
    const memberships = await this.prisma.projectMember.findMany({
      where: {
        status: MembershipStatus.ACTIVE,
        workspaceMember: {
          userId: actor.userId,
          workspaceId: actor.workspaceId,
          status: MembershipStatus.ACTIVE,
        },
        project: {
          workspaceId: actor.workspaceId,
          status: ProjectStatus.ACTIVE,
        },
      },
      include: {
        project: {
          include: {
            tasks: { select: { status: true } },
          },
        },
      },
    });

    const projectIds = memberships.map((m) => m.projectId);
    const projects = memberships.map((m) => m.project);

    const [assignedTasks, activity] =
      projectIds.length === 0
        ? [[], []]
        : await Promise.all([
            this.prisma.task.findMany({
              where: {
                projectId: { in: projectIds },
                assigneeId: actor.userId,
              },
              orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
              include: {
                project: { select: { id: true, key: true, name: true } },
                reporter: { select: { id: true, name: true, email: true } },
                assignee: { select: { id: true, name: true, email: true } },
              },
            }),
            this.prisma.activityLog.findMany({
              where: { projectId: { in: projectIds } },
              orderBy: { createdAt: 'desc' },
              take: 10,
              include: {
                actor: { select: { id: true, name: true, email: true } },
                task: {
                  select: {
                    id: true,
                    taskNumber: true,
                    title: true,
                    project: { select: { key: true } },
                  },
                },
              },
            }),
          ]);

    const openAssigned = assignedTasks.filter(
      (t) => t.status !== TaskStatus.DONE,
    );
    const overdueTasks = openAssigned.filter(
      (t) => t.dueDate !== null && t.dueDate < now,
    );
    const upcomingDueTasks = openAssigned.filter(
      (t) => t.dueDate !== null && t.dueDate >= now,
    );
    const doneCount = assignedTasks.filter(
      (t) => t.status === TaskStatus.DONE,
    ).length;

    return {
      role: WorkspaceRole.MEMBER,
      stats: [
        {
          label: 'Assigned Projects',
          value: projects.length,
          helper: 'Active memberships',
        },
        {
          label: 'My Open Tasks',
          value: openAssigned.length,
          helper: `${overdueTasks.length} overdue`,
        },
        {
          label: 'Upcoming Due',
          value: upcomingDueTasks.length,
          helper: 'Assigned to you',
        },
        {
          label: 'Completed',
          value: doneCount,
          helper: 'Assigned & Done',
        },
      ],
      projects: projects.map((p) => this.formatProjectProgress(p)),
      overdueTasks: overdueTasks.map((t) => this.formatTask(t)),
      upcomingDueTasks: upcomingDueTasks.map((t) => this.formatTask(t)),
      recentActivity: activity.map((a) => this.formatActivity(a)),
    };
  }

  private formatProjectProgress(project: {
    id: string;
    workspaceId: string;
    key: string;
    name: string;
    description: string | null;
    status: ProjectStatus;
    isDemo: boolean;
    updatedAt: Date;
    tasks: Array<{ status: TaskStatus }>;
  }) {
    const taskCounts = {
      total: project.tasks.length,
      backlog: 0,
      todo: 0,
      inProgress: 0,
      inReview: 0,
      done: 0,
    };
    for (const t of project.tasks) {
      if (t.status === TaskStatus.BACKLOG) taskCounts.backlog += 1;
      else if (t.status === TaskStatus.TODO) taskCounts.todo += 1;
      else if (t.status === TaskStatus.IN_PROGRESS) taskCounts.inProgress += 1;
      else if (t.status === TaskStatus.IN_REVIEW) taskCounts.inReview += 1;
      else if (t.status === TaskStatus.DONE) taskCounts.done += 1;
    }

    return {
      id: project.id,
      workspaceId: project.workspaceId,
      key: project.key,
      name: project.name,
      description: project.description,
      status: project.status,
      isDemo: project.isDemo,
      taskCounts,
      updatedAt: project.updatedAt,
    };
  }

  private formatTask(task: {
    id: string;
    projectId: string;
    taskNumber: number;
    title: string;
    description: string | null;
    type: string;
    priority: string;
    status: string;
    position: number;
    dueDate: Date | null;
    isDemo: boolean;
    createdAt: Date;
    updatedAt: Date;
    project: { id: string; key: string; name: string };
    reporter: { id: string; name: string; email: string };
    assignee: { id: string; name: string; email: string } | null;
  }) {
    return {
      id: task.id,
      projectId: task.projectId,
      projectKey: task.project.key,
      projectName: task.project.name,
      taskNumber: task.taskNumber,
      code: `${task.project.key}-${task.taskNumber}`,
      title: task.title,
      description: task.description,
      type: task.type,
      priority: task.priority,
      status: task.status,
      position: task.position,
      reporter: task.reporter,
      assignee: task.assignee,
      dueDate: task.dueDate,
      isDemo: task.isDemo,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }

  private formatActivity(entry: {
    id: string;
    workspaceId: string;
    projectId: string | null;
    taskId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    metadata: unknown;
    createdAt: Date;
    actor: { id: string; name: string; email: string };
    task: {
      id: string;
      taskNumber: number;
      title: string;
      project: { key: string };
    } | null;
  }) {
    return {
      id: entry.id,
      workspaceId: entry.workspaceId,
      projectId: entry.projectId,
      taskId: entry.taskId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      metadata: entry.metadata,
      actor: entry.actor,
      taskCode: entry.task
        ? `${entry.task.project.key}-${entry.task.taskNumber}`
        : null,
      taskTitle: entry.task?.title ?? null,
      createdAt: entry.createdAt,
    };
  }
}
