export type WorkspaceRole = 'ADMIN' | 'PROJECT_MANAGER' | 'MEMBER';
export type ProjectMemberRole = 'MANAGER' | 'MEMBER';
export type ProjectStatus = 'ACTIVE' | 'ARCHIVED';
export type TaskType = 'TASK' | 'BUG' | 'FEATURE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskStatus =
  | 'BACKLOG'
  | 'TODO'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'DONE';

export type ActivityAction =
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_STATUS_CHANGED'
  | 'TASK_ASSIGNED'
  | 'TASK_MOVED'
  | 'COMMENT_ADDED';

export interface User {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  isDemo: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  user: User;
  role: WorkspaceRole;
  status?: 'ACTIVE' | 'INACTIVE';
  isActive?: boolean;
  isDemo: boolean;
  managedProjectId?: string | null;
  assignedProjectCount: number;
  createdAt: string;
}

export interface InvitationProjectAssignment {
  projectId: string;
  projectName: string;
  projectKey: string;
  projectRole: ProjectMemberRole;
}

export interface Invitation {
  id: string;
  email?: string;
  role: WorkspaceRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  invitedByName?: string;
  invitedBy?: { id: string; name: string; email: string };
  projectAssignments: InvitationProjectAssignment[];
}

export interface Project {
  id: string;
  workspaceId: string;
  key: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  isDemo: boolean;
  callerProjectRole: ProjectMemberRole | null;
  managerName: string | null;
  memberCount: number;
  taskCounts: {
    total: number;
    backlog: number;
    todo: number;
    inProgress: number;
    inReview: number;
    done: number;
  };
  updatedAt: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  workspaceMemberId: string;
  user: User;
  workspaceRole: WorkspaceRole;
  projectRole: ProjectMemberRole;
  status?: 'ACTIVE' | 'INACTIVE';
  isActive?: boolean;
}

export interface Task {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  taskNumber: number;
  code: string;
  title: string;
  description: string | null;
  type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  position: number;
  reporter: User;
  assignee: User | null;
  dueDate: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  taskId: string;
  author: User;
  body: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  taskId: string;
  actor: User;
  action: ActivityAction;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ProjectTemplate {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  defaultKeyPrefix: string;
  taskCount: number;
}

export interface DashboardSummary {
  role: WorkspaceRole;
  stats: {
    label: string;
    value: number;
    helper: string;
  }[];
  projects: Project[];
  dueTasks: Task[];
  recentActivity: (ActivityLog & { taskCode: string; taskTitle: string })[];
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
