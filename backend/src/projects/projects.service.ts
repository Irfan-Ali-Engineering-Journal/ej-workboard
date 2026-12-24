import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActivityAction,
  MembershipStatus,
  ProjectMemberRole,
  ProjectStatus,
  TaskStatus,
  WorkspaceRole,
} from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateProjectDto,
  ListProjectsQueryDto,
  UpdateProjectDto,
} from './dto/projects.dto';

export interface ProjectProgressSummary {
  total: number;
  backlog: number;
  todo: number;
  inProgress: number;
  inReview: number;
  done: number;
}

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async createProject(actor: CurrentUserContext, dto: CreateProjectDto) {
    const key = dto.key.trim().toUpperCase();

    const existing = await this.prisma.project.findUnique({
      where: {
        workspaceId_key: {
          workspaceId: actor.workspaceId,
          key,
        },
      },
    });
    if (existing) {
      throw new ConflictException(
        `Project key "${key}" already exists in this workspace`,
      );
    }

    const { project, createdTasks } = await this.prisma.$transaction(
      async (tx) => {
        const template = dto.templateId
          ? await tx.projectTemplate.findUnique({
              where: { id: dto.templateId },
              include: {
                tasks: {
                  orderBy: [{ status: 'asc' }, { position: 'asc' }],
                },
              },
            })
          : null;

        if (dto.templateId && !template) {
          throw new BadRequestException('Project template not found');
        }

        const created = await tx.project.create({
          data: {
            workspaceId: actor.workspaceId,
            key,
            name: dto.name.trim(),
            description: dto.description?.trim() ?? null,
            status: ProjectStatus.ACTIVE,
            createdById: actor.userId,
            templateId: template?.id ?? null,
            isDemo: false,
          },
        });

        await tx.activityLog.create({
          data: {
            workspaceId: actor.workspaceId,
            projectId: created.id,
            entityType: 'PROJECT',
            entityId: created.id,
            actorId: actor.userId,
            action: ActivityAction.PROJECT_CREATED,
            isDemo: false,
            metadata: {
              key: created.key,
              name: created.name,
              ...(template ? { templateSlug: template.slug } : {}),
            },
          },
        });

        const tasksList: Array<{ status: TaskStatus }> = [];
        if (template && template.tasks.length > 0) {
          for (let i = 0; i < template.tasks.length; i += 1) {
            const tplTask = template.tasks[i];
            const createdTask = await tx.task.create({
              data: {
                projectId: created.id,
                taskNumber: i + 1,
                title: tplTask.title,
                description: tplTask.description,
                type: tplTask.type,
                priority: tplTask.priority,
                status: tplTask.status,
                position: tplTask.position,
                reporterId: actor.userId,
                isDemo: false,
              },
            });
            tasksList.push({ status: createdTask.status });

            await tx.activityLog.create({
              data: {
                workspaceId: actor.workspaceId,
                projectId: created.id,
                taskId: createdTask.id,
                entityType: 'TASK',
                entityId: createdTask.id,
                actorId: actor.userId,
                action: ActivityAction.TASK_CREATED,
                isDemo: false,
                metadata: {
                  title: createdTask.title,
                  type: createdTask.type,
                  priority: createdTask.priority,
                  status: createdTask.status,
                },
              },
            });
          }
        }

        return { project: created, createdTasks: tasksList };
      },
    );

    const taskCounts = this.emptyProgress();
    for (const t of createdTasks) {
      taskCounts.total += 1;
      if (t.status === TaskStatus.BACKLOG) taskCounts.backlog += 1;
      else if (t.status === TaskStatus.TODO) taskCounts.todo += 1;
      else if (t.status === TaskStatus.IN_PROGRESS) taskCounts.inProgress += 1;
      else if (t.status === TaskStatus.IN_REVIEW) taskCounts.inReview += 1;
      else if (t.status === TaskStatus.DONE) taskCounts.done += 1;
    }

    return {
      ...project,
      callerProjectRole: null,
      managerName: null,
      memberCount: 0,
      taskCounts,
    };
  }

  async listProjects(actor: CurrentUserContext, query: ListProjectsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where = {
      workspaceId: actor.workspaceId,
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { key: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(actor.role !== WorkspaceRole.ADMIN
        ? {
            members: {
              some: {
                status: MembershipStatus.ACTIVE,
                workspaceMember: {
                  userId: actor.userId,
                  status: MembershipStatus.ACTIVE,
                },
              },
            },
          }
        : {}),
    };

    const [projects, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          members: {
            where: { status: MembershipStatus.ACTIVE },
            include: {
              workspaceMember: {
                include: {
                  user: { select: { id: true, name: true } },
                },
              },
            },
          },
          tasks: {
            select: { status: true },
          },
        },
      }),
      this.prisma.project.count({ where }),
    ]);

    return {
      items: projects.map((p) => this.formatProjectSummary(p, actor.userId)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getProjectById(actor: CurrentUserContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        workspaceId: actor.workspaceId,
      },
      include: {
        members: {
          where: { status: MembershipStatus.ACTIVE },
          include: {
            workspaceMember: {
              include: {
                user: { select: { id: true, name: true } },
              },
            },
          },
        },
        tasks: {
          select: { status: true },
        },
      },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const callerMembership = project.members.find(
      (m) => m.workspaceMember.userId === actor.userId,
    );

    if (actor.role !== WorkspaceRole.ADMIN && !callerMembership) {
      throw new ForbiddenException('You do not have access to this project');
    }

    return this.formatProjectSummary(project, actor.userId);
  }

  async updateProject(
    actor: CurrentUserContext,
    projectId: string,
    dto: UpdateProjectDto,
  ) {
    const existing = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId: actor.workspaceId },
    });
    if (!existing) {
      throw new NotFoundException('Project not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.project.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() || null }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: {
          members: {
            where: { status: MembershipStatus.ACTIVE },
            include: {
              workspaceMember: {
                include: {
                  user: { select: { id: true, name: true } },
                },
              },
            },
          },
          tasks: {
            select: { status: true },
          },
        },
      });

      const action =
        dto.status === ProjectStatus.ARCHIVED &&
        existing.status !== ProjectStatus.ARCHIVED
          ? ActivityAction.PROJECT_ARCHIVED
          : dto.status === ProjectStatus.ACTIVE &&
              existing.status !== ProjectStatus.ACTIVE
            ? ActivityAction.PROJECT_UNARCHIVED
            : ActivityAction.PROJECT_UPDATED;

      if (action === ActivityAction.PROJECT_ARCHIVED) {
        // Free the Project Manager's active MANAGER slot in uq_pm_one_active_project
        // while preserving their historical MEMBER read access to the archived project.
        await tx.projectMember.updateMany({
          where: {
            projectId: saved.id,
            projectRole: ProjectMemberRole.MANAGER,
            status: MembershipStatus.ACTIVE,
          },
          data: { projectRole: ProjectMemberRole.MEMBER },
        });
      }

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          projectId: saved.id,
          entityType: 'PROJECT',
          entityId: saved.id,
          actorId: actor.userId,
          action,
          metadata: { key: saved.key, status: saved.status },
        },
      });

      return saved;
    });

    return this.formatProjectSummary(updated, actor.userId);
  }

  async setArchiveStatus(
    actor: CurrentUserContext,
    projectId: string,
    status: ProjectStatus,
  ) {
    const existing = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId: actor.workspaceId },
    });
    if (!existing) {
      throw new NotFoundException('Project not found');
    }

    if (existing.status === status) {
      throw new ConflictException(
        `Project is already ${status.toLowerCase()}`,
      );
    }

    return this.updateProject(actor, projectId, { status });
  }

  private emptyProgress(): ProjectProgressSummary {
    return {
      total: 0,
      backlog: 0,
      todo: 0,
      inProgress: 0,
      inReview: 0,
      done: 0,
    };
  }

  private formatProjectSummary(
    project: {
      id: string;
      workspaceId: string;
      key: string;
      name: string;
      description: string | null;
      status: ProjectStatus;
      isDemo: boolean;
      createdAt: Date;
      updatedAt: Date;
      members: Array<{
        projectRole: ProjectMemberRole;
        workspaceMember: {
          userId: string;
          user: { id: string; name: string };
        };
      }>;
      tasks: Array<{ status: TaskStatus }>;
    },
    callerUserId: string,
  ) {
    const taskCounts = this.emptyProgress();
    for (const task of project.tasks) {
      taskCounts.total += 1;
      if (task.status === TaskStatus.BACKLOG) taskCounts.backlog += 1;
      else if (task.status === TaskStatus.TODO) taskCounts.todo += 1;
      else if (task.status === TaskStatus.IN_PROGRESS) taskCounts.inProgress += 1;
      else if (task.status === TaskStatus.IN_REVIEW) taskCounts.inReview += 1;
      else if (task.status === TaskStatus.DONE) taskCounts.done += 1;
    }

    const manager = project.members.find(
      (m) => m.projectRole === ProjectMemberRole.MANAGER,
    );
    const callerMembership = project.members.find(
      (m) => m.workspaceMember.userId === callerUserId,
    );

    return {
      id: project.id,
      workspaceId: project.workspaceId,
      key: project.key,
      name: project.name,
      description: project.description,
      status: project.status,
      isDemo: project.isDemo,
      callerProjectRole: callerMembership?.projectRole ?? null,
      managerName: manager?.workspaceMember.user.name ?? null,
      memberCount: project.members.length,
      taskCounts,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }
}
