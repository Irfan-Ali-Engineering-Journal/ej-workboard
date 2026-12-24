import type {
  ActivityLog,
  Comment,
  DashboardSummary,
  Invitation,
  Project,
  ProjectMember,
  ProjectTemplate,
  Task,
  User,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '@/types/domain';

const USERS: Record<string, User> = {
  admin: {
    id: 'u-admin',
    email: 'aisha.khan@ejworkboard.local',
    name: 'Aisha Khan',
    isActive: true,
    isDemo: false,
  },
  pm: {
    id: 'u-pm',
    email: 'marcus.chen@ejworkboard.local',
    name: 'Marcus Chen',
    isActive: true,
    isDemo: false,
  },
  member: {
    id: 'u-member',
    email: 'elena.rostova@ejworkboard.local',
    name: 'Elena Rostova',
    isActive: true,
    isDemo: false,
  },
  member2: {
    id: 'u-member-2',
    email: 'david.okafor@ejworkboard.local',
    name: 'David Okafor',
    isActive: true,
    isDemo: false,
  },
};

const WORKSPACE: Workspace = {
  id: 'ws-1',
  name: 'Northstar Engineering',
  slug: 'northstar-engineering',
};

const WORKSPACE_MEMBERS: WorkspaceMember[] = [
  {
    id: 'wm-1',
    workspaceId: WORKSPACE.id,
    userId: USERS.admin.id,
    user: USERS.admin,
    role: 'ADMIN',
    isActive: true,
    isDemo: false,
    managedProjectId: null,
    assignedProjectCount: 3,
    createdAt: '2026-11-01T09:00:00Z',
  },
  {
    id: 'wm-2',
    workspaceId: WORKSPACE.id,
    userId: USERS.pm.id,
    user: USERS.pm,
    role: 'PROJECT_MANAGER',
    isActive: true,
    isDemo: false,
    managedProjectId: 'proj-1',
    assignedProjectCount: 2,
    createdAt: '2026-11-03T10:30:00Z',
  },
  {
    id: 'wm-3',
    workspaceId: WORKSPACE.id,
    userId: USERS.member.id,
    user: USERS.member,
    role: 'MEMBER',
    isActive: true,
    isDemo: false,
    managedProjectId: null,
    assignedProjectCount: 2,
    createdAt: '2026-11-05T14:15:00Z',
  },
  {
    id: 'wm-4',
    workspaceId: WORKSPACE.id,
    userId: USERS.member2.id,
    user: USERS.member2,
    role: 'MEMBER',
    isActive: true,
    isDemo: false,
    managedProjectId: null,
    assignedProjectCount: 1,
    createdAt: '2026-11-10T11:00:00Z',
  },
];

const PROJECTS: Project[] = [
  {
    id: 'proj-1',
    workspaceId: WORKSPACE.id,
    key: 'CORE',
    name: 'Core Platform API',
    description:
      'Authentication, workspace tenancy, and RBAC policy enforcement services.',
    status: 'ACTIVE',
    isDemo: false,
    callerProjectRole: 'MANAGER',
    managerName: USERS.pm.name,
    memberCount: 4,
    taskCounts: {
      total: 5,
      backlog: 1,
      todo: 1,
      inProgress: 1,
      inReview: 1,
      done: 1,
    },
    updatedAt: '2026-12-22T16:40:00Z',
  },
  {
    id: 'proj-2',
    workspaceId: WORKSPACE.id,
    key: 'WEB',
    name: 'Customer Portal Launch',
    description:
      'Next.js App Router portal, Kanban board, and role-specific dashboards.',
    status: 'ACTIVE',
    isDemo: false,
    callerProjectRole: 'MEMBER',
    managerName: null,
    memberCount: 3,
    taskCounts: {
      total: 3,
      backlog: 0,
      todo: 1,
      inProgress: 1,
      inReview: 0,
      done: 1,
    },
    updatedAt: '2026-12-21T11:20:00Z',
  },
  {
    id: 'proj-3',
    workspaceId: WORKSPACE.id,
    key: 'BUGS',
    name: 'Q4 Reliability & Bug Triage',
    description: 'Regression fixes, query indexing, and latency improvements.',
    status: 'ACTIVE',
    isDemo: true,
    callerProjectRole: null,
    managerName: null,
    memberCount: 2,
    taskCounts: {
      total: 2,
      backlog: 1,
      todo: 1,
      inProgress: 0,
      inReview: 0,
      done: 0,
    },
    updatedAt: '2026-12-20T09:10:00Z',
  },
];

const PROJECT_MEMBERS: ProjectMember[] = [
  {
    id: 'pm-1',
    projectId: 'proj-1',
    workspaceMemberId: 'wm-1',
    user: USERS.admin,
    workspaceRole: 'ADMIN',
    projectRole: 'MEMBER',
    isActive: true,
  },
  {
    id: 'pm-2',
    projectId: 'proj-1',
    workspaceMemberId: 'wm-2',
    user: USERS.pm,
    workspaceRole: 'PROJECT_MANAGER',
    projectRole: 'MANAGER',
    isActive: true,
  },
  {
    id: 'pm-3',
    projectId: 'proj-1',
    workspaceMemberId: 'wm-3',
    user: USERS.member,
    workspaceRole: 'MEMBER',
    projectRole: 'MEMBER',
    isActive: true,
  },
  {
    id: 'pm-4',
    projectId: 'proj-1',
    workspaceMemberId: 'wm-4',
    user: USERS.member2,
    workspaceRole: 'MEMBER',
    projectRole: 'MEMBER',
    isActive: true,
  },
  {
    id: 'pm-5',
    projectId: 'proj-2',
    workspaceMemberId: 'wm-2',
    user: USERS.pm,
    workspaceRole: 'PROJECT_MANAGER',
    projectRole: 'MEMBER',
    isActive: true,
  },
  {
    id: 'pm-6',
    projectId: 'proj-2',
    workspaceMemberId: 'wm-3',
    user: USERS.member,
    workspaceRole: 'MEMBER',
    projectRole: 'MEMBER',
    isActive: true,
  },
];

const TASKS: Task[] = [
  {
    id: 'task-1',
    projectId: 'proj-1',
    projectKey: 'CORE',
    projectName: 'Core Platform API',
    taskNumber: 1,
    code: 'CORE-1',
    title: 'Implement refresh token rotation with reuse detection',
    description:
      'Store SHA-256 hashes in refresh_sessions and revoke the entire token family if a rotated token is replayed.',
    type: 'FEATURE',
    priority: 'CRITICAL',
    status: 'IN_PROGRESS',
    position: 100,
    reporter: USERS.admin,
    assignee: USERS.member,
    dueDate: '2026-12-26T17:00:00Z',
    isDemo: false,
    createdAt: '2026-12-18T10:00:00Z',
    updatedAt: '2026-12-22T15:00:00Z',
  },
  {
    id: 'task-2',
    projectId: 'proj-1',
    projectKey: 'CORE',
    projectName: 'Core Platform API',
    taskNumber: 2,
    code: 'CORE-2',
    title: 'Enforce partial unique index for single active PM assignment',
    description:
      'Add PostgreSQL partial unique index on project_members(workspace_member_id) WHERE project_role = MANAGER AND is_active = true.',
    type: 'TASK',
    priority: 'HIGH',
    status: 'IN_REVIEW',
    position: 100,
    reporter: USERS.pm,
    assignee: USERS.member2,
    dueDate: '2026-12-25T17:00:00Z',
    isDemo: false,
    createdAt: '2026-12-19T11:30:00Z',
    updatedAt: '2026-12-22T14:20:00Z',
  },
  {
    id: 'task-3',
    projectId: 'proj-1',
    projectKey: 'CORE',
    projectName: 'Core Platform API',
    taskNumber: 3,
    code: 'CORE-3',
    title: 'Fix 500 error when accepting an already revoked invitation',
    description:
      'Ensure /api/invitations/accept returns 410 Gone with a clean JSON error envelope.',
    type: 'BUG',
    priority: 'HIGH',
    status: 'TODO',
    position: 100,
    reporter: USERS.member,
    assignee: USERS.member,
    dueDate: '2026-12-28T17:00:00Z',
    isDemo: false,
    createdAt: '2026-12-20T08:45:00Z',
    updatedAt: '2026-12-21T09:15:00Z',
  },
  {
    id: 'task-4',
    projectId: 'proj-1',
    projectKey: 'CORE',
    projectName: 'Core Platform API',
    taskNumber: 4,
    code: 'CORE-4',
    title: 'Add structured log redaction for sensitive headers and DTOs',
    description:
      'Redact authorization, password, currentPassword, newPassword, token, and refreshToken fields.',
    type: 'TASK',
    priority: 'MEDIUM',
    status: 'BACKLOG',
    position: 100,
    reporter: USERS.admin,
    assignee: null,
    dueDate: null,
    isDemo: false,
    createdAt: '2026-12-21T13:00:00Z',
    updatedAt: '2026-12-21T13:00:00Z',
  },
  {
    id: 'task-5',
    projectId: 'proj-1',
    projectKey: 'CORE',
    projectName: 'Core Platform API',
    taskNumber: 5,
    code: 'CORE-5',
    title: 'Scaffold health endpoint with PostgreSQL readiness check',
    description: 'Expose GET /api/health for Docker container healthchecks.',
    type: 'TASK',
    priority: 'LOW',
    status: 'DONE',
    position: 100,
    reporter: USERS.admin,
    assignee: USERS.pm,
    dueDate: '2026-12-22T17:00:00Z',
    isDemo: false,
    createdAt: '2026-12-15T09:00:00Z',
    updatedAt: '2026-12-22T12:00:00Z',
  },
  {
    id: 'task-6',
    projectId: 'proj-2',
    projectKey: 'WEB',
    projectName: 'Customer Portal Launch',
    taskNumber: 1,
    code: 'WEB-1',
    title: 'Build Kanban board columns with persistent ordering states',
    description:
      'Support Backlog, Todo, In Progress, In Review, Done with optimistic UI and rollback on 403.',
    type: 'FEATURE',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    position: 100,
    reporter: USERS.admin,
    assignee: USERS.member,
    dueDate: '2026-12-29T17:00:00Z',
    isDemo: false,
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-22T16:10:00Z',
  },
  {
    id: 'task-7',
    projectId: 'proj-2',
    projectKey: 'WEB',
    projectName: 'Customer Portal Launch',
    taskNumber: 2,
    code: 'WEB-2',
    title: 'Configure Next.js /api rewrite to internal backend service',
    description: 'Ensure browser code never references backend:4000 directly.',
    type: 'TASK',
    priority: 'CRITICAL',
    status: 'DONE',
    position: 100,
    reporter: USERS.admin,
    assignee: USERS.pm,
    dueDate: '2026-12-22T17:00:00Z',
    isDemo: false,
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-22T10:00:00Z',
  },
];

const COMMENTS: Comment[] = [
  {
    id: 'c-1',
    taskId: 'task-1',
    author: USERS.pm,
    body: 'Make sure we test concurrent refresh requests so legitimate parallel tabs do not accidentally trip reuse detection.',
    createdAt: '2026-12-22T14:00:00Z',
  },
  {
    id: 'c-2',
    taskId: 'task-1',
    author: USERS.member,
    body: 'Added a short grace window check in the spec; writing integration tests for token family revocation next.',
    createdAt: '2026-12-22T15:15:00Z',
  },
];

const ACTIVITY_LOGS: (ActivityLog & { taskCode: string; taskTitle: string })[] = [
  {
    id: 'act-1',
    taskId: 'task-1',
    taskCode: 'CORE-1',
    taskTitle: 'Implement refresh token rotation with reuse detection',
    actor: USERS.member,
    action: 'TASK_STATUS_CHANGED',
    summary: 'moved status from Todo to In Progress',
    metadata: { from: 'TODO', to: 'IN_PROGRESS' },
    createdAt: '2026-12-22T15:00:00Z',
  },
  {
    id: 'act-2',
    taskId: 'task-1',
    taskCode: 'CORE-1',
    taskTitle: 'Implement refresh token rotation with reuse detection',
    actor: USERS.pm,
    action: 'COMMENT_ADDED',
    summary: 'commented on CORE-1',
    metadata: {},
    createdAt: '2026-12-22T14:00:00Z',
  },
  {
    id: 'act-3',
    taskId: 'task-2',
    taskCode: 'CORE-2',
    taskTitle: 'Enforce partial unique index for single active PM assignment',
    actor: USERS.member2,
    action: 'TASK_STATUS_CHANGED',
    summary: 'moved status from In Progress to In Review',
    metadata: { from: 'IN_PROGRESS', to: 'IN_REVIEW' },
    createdAt: '2026-12-22T14:20:00Z',
  },
];

const INVITATIONS: Invitation[] = [
  {
    id: 'inv-1',
    role: 'MEMBER',
    status: 'PENDING',
    expiresAt: '2026-12-30T12:00:00Z',
    acceptedAt: null,
    revokedAt: null,
    createdAt: '2026-12-22T12:00:00Z',
    invitedByName: USERS.admin.name,
    projectAssignments: [
      {
        projectId: 'proj-2',
        projectName: 'Customer Portal Launch',
        projectKey: 'WEB',
        projectRole: 'MEMBER',
      },
    ],
  },
  {
    id: 'inv-2',
    role: 'PROJECT_MANAGER',
    status: 'ACCEPTED',
    expiresAt: '2026-12-10T12:00:00Z',
    acceptedAt: '2026-11-03T10:30:00Z',
    revokedAt: null,
    createdAt: '2026-11-01T12:00:00Z',
    invitedByName: USERS.admin.name,
    projectAssignments: [
      {
        projectId: 'proj-1',
        projectName: 'Core Platform API',
        projectKey: 'CORE',
        projectRole: 'MANAGER',
      },
    ],
  },
];

const TEMPLATES: ProjectTemplate[] = [
  {
    id: 'tpl-1',
    slug: 'software-product-development',
    name: 'Software Product Development',
    category: 'Product Engineering',
    description: 'Architecture, sprint backlog, API endpoints, and QA verification.',
    defaultKeyPrefix: 'SPD',
    taskCount: 8,
  },
  {
    id: 'tpl-2',
    slug: 'bug-fixing-maintenance',
    name: 'Bug Fixing and Maintenance',
    category: 'Reliability & Ops',
    description: 'Triage, root-cause analysis, regression tests, and patch verification.',
    defaultKeyPrefix: 'BUG',
    taskCount: 6,
  },
  {
    id: 'tpl-3',
    slug: 'website-launch',
    name: 'Website Launch',
    category: 'Web & Marketing',
    description: 'Design QA, accessibility audit, SEO metadata, and launch checklist.',
    defaultKeyPrefix: 'WEB',
    taskCount: 7,
  },
  {
    id: 'tpl-4',
    slug: 'mobile-application-development',
    name: 'Mobile Application Development',
    category: 'Mobile Engineering',
    description: 'Navigation shell, offline sync, store assets, and release validation.',
    defaultKeyPrefix: 'MOB',
    taskCount: 8,
  },
];

export function getPreviewUserForRole(role: WorkspaceRole): User {
  if (role === 'ADMIN') return USERS.admin;
  if (role === 'PROJECT_MANAGER') return USERS.pm;
  return USERS.member;
}

export const mockRepository = {
  getWorkspace(): Workspace {
    return WORKSPACE;
  },

  getTeamMembers(): WorkspaceMember[] {
    return WORKSPACE_MEMBERS;
  },

  getInvitations(): Invitation[] {
    return INVITATIONS;
  },

  getTemplates(): ProjectTemplate[] {
    return TEMPLATES;
  },

  getProjectsForRole(role: WorkspaceRole): Project[] {
    if (role === 'ADMIN') return PROJECTS;
    const currentUser = getPreviewUserForRole(role);
    const memberProjectIds = new Set(
      PROJECT_MEMBERS.filter((pm) => pm.user.id === currentUser.id).map(
        (pm) => pm.projectId,
      ),
    );
    return PROJECTS.filter((p) => memberProjectIds.has(p.id)).map((p) => {
      const membership = PROJECT_MEMBERS.find(
        (pm) => pm.projectId === p.id && pm.user.id === currentUser.id,
      );
      return {
        ...p,
        callerProjectRole: membership?.projectRole ?? null,
      };
    });
  },

  getProjectById(projectId: string, role: WorkspaceRole): Project | null {
    const accessible = this.getProjectsForRole(role);
    return accessible.find((p) => p.id === projectId) ?? null;
  },

  getProjectMembers(projectId: string): ProjectMember[] {
    return PROJECT_MEMBERS.filter((pm) => pm.projectId === projectId);
  },

  getProjectTasks(projectId: string): Task[] {
    return TASKS.filter((t) => t.projectId === projectId);
  },

  getMyTasks(role: WorkspaceRole): Task[] {
    const user = getPreviewUserForRole(role);
    return TASKS.filter((t) => t.assignee?.id === user.id);
  },

  getTaskById(taskId: string): Task | null {
    return TASKS.find((t) => t.id === taskId) ?? null;
  },

  getTaskComments(taskId: string): Comment[] {
    return COMMENTS.filter((c) => c.taskId === taskId);
  },

  getTaskActivity(taskId: string): ActivityLog[] {
    return ACTIVITY_LOGS.filter((a) => a.taskId === taskId);
  },

  getDashboard(role: WorkspaceRole): DashboardSummary {
    const projects = this.getProjectsForRole(role);
    const accessibleIds = new Set(projects.map((p) => p.id));
    const accessibleTasks = TASKS.filter((t) => accessibleIds.has(t.projectId));
    const user = getPreviewUserForRole(role);
    const myTasks = accessibleTasks.filter((t) => t.assignee?.id === user.id);
    const inProgressCount = accessibleTasks.filter(
      (t) => t.status === 'IN_PROGRESS',
    ).length;

    const stats =
      role === 'ADMIN'
        ? [
            { label: 'Active Projects', value: projects.length, helper: 'Workspace total' },
            { label: 'Open Tasks', value: accessibleTasks.length, helper: `${inProgressCount} in progress` },
            { label: 'Workspace Members', value: WORKSPACE_MEMBERS.length, helper: '1 Admin, 1 PM, 2 Members' },
            { label: 'Pending Invites', value: INVITATIONS.filter((i) => i.status === 'PENDING').length, helper: 'Single-use links' },
          ]
        : role === 'PROJECT_MANAGER'
          ? [
              { label: 'Managed Project', value: 1, helper: 'CORE — Core Platform API' },
              { label: 'Accessible Tasks', value: accessibleTasks.length, helper: `${inProgressCount} in progress` },
              { label: 'My Assigned Tasks', value: myTasks.length, helper: 'Across active projects' },
              { label: 'In Review', value: accessibleTasks.filter((t) => t.status === 'IN_REVIEW').length, helper: 'Awaiting sign-off' },
            ]
          : [
              { label: 'Assigned Projects', value: projects.length, helper: 'Active memberships' },
              { label: 'My Tasks', value: myTasks.length, helper: `${myTasks.filter((t) => t.status === 'IN_PROGRESS').length} in progress` },
              { label: 'To Do', value: myTasks.filter((t) => t.status === 'TODO').length, helper: 'Ready to pick up' },
              { label: 'Completed', value: myTasks.filter((t) => t.status === 'DONE').length, helper: 'Marked Done' },
            ];

    return {
      role,
      stats,
      projects,
      dueTasks: (role === 'MEMBER' ? myTasks : accessibleTasks).filter(
        (t) => t.status !== 'DONE',
      ),
      recentActivity: ACTIVITY_LOGS,
    };
  },
};
