import { apiRequest } from '@/lib/api-client';
import type {
  ActivityLog,
  Comment,
  Invitation,
  PaginatedResponse,
  Project,
  ProjectMember,
  ProjectMemberRole,
  ProjectStatus,
  ProjectTemplate,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '@/types/domain';

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: WorkspaceRole;
  };
  workspace: Workspace;
}

export interface AuthMeResponse {
  user: {
    id: string;
    email: string;
    name: string;
    role: WorkspaceRole;
  };
  workspace: Workspace;
}

export const authApi = {
  register(payload: {
    name: string;
    email: string;
    password: string;
    workspaceName: string;
  }) {
    return apiRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
      skipAuthRefresh: true,
    });
  },

  login(payload: { email: string; password: string }) {
    return apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
      skipAuthRefresh: true,
    });
  },

  me() {
    return apiRequest<AuthMeResponse>('/auth/me');
  },

  logout(refreshToken: string) {
    return apiRequest<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
      skipAuthRefresh: true,
    });
  },

  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return apiRequest<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const membersApi = {
  list(params?: { role?: WorkspaceRole; page?: number; limit?: number }) {
    const search = new URLSearchParams();
    if (params?.role) search.set('role', params.role);
    if (params?.page) search.set('page', String(params.page));
    if (params?.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    return apiRequest<PaginatedResponse<WorkspaceMember>>(
      `/members${qs ? `?${qs}` : ''}`,
    );
  },

  updateRole(memberId: string, role: WorkspaceRole) {
    return apiRequest<WorkspaceMember>(`/members/${memberId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },

  remove(memberId: string) {
    return apiRequest<void>(`/members/${memberId}`, {
      method: 'DELETE',
    });
  },
};

export interface CreateInvitationResponse {
  id: string;
  email: string;
  role: WorkspaceRole;
  status: string;
  expiresAt: string;
  inviteUrl: string;
  projectAssignments: Array<{
    projectId: string;
    projectKey: string;
    projectName: string;
    projectRole: ProjectMemberRole;
  }>;
}

export const invitationsApi = {
  list(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<Invitation[]>(`/invitations${qs}`);
  },

  create(payload: {
    email: string;
    role: WorkspaceRole;
    expiresInHours?: number;
    projectAssignments?: Array<{
      projectId: string;
      projectRole?: ProjectMemberRole;
    }>;
  }) {
    return apiRequest<CreateInvitationResponse>('/invitations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  revoke(id: string) {
    return apiRequest<void>(`/invitations/${id}`, { method: 'DELETE' });
  },

  accept(payload: {
    token: string;
    name: string;
    email: string;
    password: string;
  }) {
    return apiRequest<AuthSessionResponse>('/invitations/accept', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
      skipAuthRefresh: true,
    });
  },
};

export const projectsApi = {
  list(params?: {
    status?: ProjectStatus;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const search = new URLSearchParams();
    if (params?.status) search.set('status', params.status);
    if (params?.search) search.set('search', params.search);
    if (params?.page) search.set('page', String(params.page));
    if (params?.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    return apiRequest<PaginatedResponse<Project>>(
      `/projects${qs ? `?${qs}` : ''}`,
    );
  },

  getById(projectId: string) {
    return apiRequest<Project>(`/projects/${projectId}`);
  },

  create(payload: {
    name: string;
    key: string;
    description?: string;
    templateId?: string;
  }) {
    return apiRequest<Project>('/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  archive(projectId: string) {
    return apiRequest<Project>(`/projects/${projectId}/archive`, {
      method: 'POST',
    });
  },

  unarchive(projectId: string) {
    return apiRequest<Project>(`/projects/${projectId}/unarchive`, {
      method: 'POST',
    });
  },
};

export const projectMembersApi = {
  list(projectId: string) {
    return apiRequest<ProjectMember[]>(`/projects/${projectId}/members`);
  },

  add(
    projectId: string,
    payload: { workspaceMemberId: string; projectRole?: ProjectMemberRole },
  ) {
    return apiRequest<ProjectMember>(`/projects/${projectId}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  assignManager(projectId: string, workspaceMemberId: string) {
    return apiRequest<ProjectMember>(`/projects/${projectId}/manager`, {
      method: 'PUT',
      body: JSON.stringify({ workspaceMemberId }),
    });
  },

  remove(projectId: string, workspaceMemberId: string) {
    return apiRequest<void>(
      `/projects/${projectId}/members/${workspaceMemberId}`,
      { method: 'DELETE' },
    );
  },
};

export const tasksApi = {
  listByProject(
    projectId: string,
    params?: {
      status?: TaskStatus;
      priority?: TaskPriority;
      type?: TaskType;
      assigneeId?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const search = new URLSearchParams();
    if (params?.status) search.set('status', params.status);
    if (params?.priority) search.set('priority', params.priority);
    if (params?.type) search.set('type', params.type);
    if (params?.assigneeId) search.set('assigneeId', params.assigneeId);
    if (params?.search) search.set('search', params.search);
    if (params?.page) search.set('page', String(params.page));
    if (params?.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    return apiRequest<PaginatedResponse<Task>>(
      `/projects/${projectId}/tasks${qs ? `?${qs}` : ''}`,
    );
  },

  getById(taskId: string) {
    return apiRequest<Task>(`/tasks/${taskId}`);
  },

  create(
    projectId: string,
    payload: {
      title: string;
      description?: string | null;
      type: TaskType;
      priority: TaskPriority;
      status?: TaskStatus;
      assigneeId?: string | null;
      dueDate?: string | null;
    },
  ) {
    return apiRequest<Task>(`/projects/${projectId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    taskId: string,
    payload: {
      title?: string;
      description?: string | null;
      type?: TaskType;
      priority?: TaskPriority;
      status?: TaskStatus;
      assigneeId?: string | null;
      dueDate?: string | null;
    },
  ) {
    return apiRequest<Task>(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateStatus(taskId: string, status: TaskStatus) {
    return apiRequest<Task>(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  move(taskId: string, payload: { status: TaskStatus; position: number }) {
    return apiRequest<Task>(`/tasks/${taskId}/move`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  remove(taskId: string) {
    return apiRequest<void>(`/tasks/${taskId}`, { method: 'DELETE' });
  },
};

export const commentsApi = {
  list(taskId: string) {
    return apiRequest<PaginatedResponse<Comment>>(`/tasks/${taskId}/comments`);
  },

  create(taskId: string, body: string) {
    return apiRequest<Comment>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  remove(commentId: string) {
    return apiRequest<void>(`/comments/${commentId}`, { method: 'DELETE' });
  },
};

export interface ApiActivityItem {
  id: string;
  workspaceId: string;
  projectId: string | null;
  taskId: string | null;
  entityType: string;
  entityId: string;
  action: ActivityLog['action'];
  metadata: Record<string, unknown>;
  actor: { id: string; name: string; email: string };
  taskCode: string | null;
  taskTitle: string | null;
  createdAt: string;
}

export const activityApi = {
  listByTask(taskId: string) {
    return apiRequest<PaginatedResponse<ApiActivityItem>>(
      `/tasks/${taskId}/activity`,
    );
  },

  listByProject(projectId: string) {
    return apiRequest<PaginatedResponse<ApiActivityItem>>(
      `/projects/${projectId}/activity`,
    );
  },

  listWorkspace() {
    return apiRequest<PaginatedResponse<ApiActivityItem>>('/activity');
  },
};

export interface ApiDashboardResponse {
  role: WorkspaceRole;
  stats: Array<{ label: string; value: number; helper: string }>;
  projects: Array<{
    id: string;
    workspaceId: string;
    key: string;
    name: string;
    description: string | null;
    status: ProjectStatus;
    isDemo: boolean;
    taskCounts: {
      total: number;
      backlog: number;
      todo: number;
      inProgress: number;
      inReview: number;
      done: number;
    };
    updatedAt: string;
  }>;
  overdueTasks: Task[];
  upcomingDueTasks: Task[];
  recentActivity: ApiActivityItem[];
}

export const dashboardApi = {
  get() {
    return apiRequest<ApiDashboardResponse>('/dashboard');
  },
};

export interface UserProfileResponse {
  id: string;
  email: string;
  name: string;
  initials: string;
  role: WorkspaceRole;
  workspace: Workspace;
}

export const usersApi = {
  getProfile() {
    return apiRequest<UserProfileResponse>('/users/me');
  },

  updateProfile(name: string) {
    return apiRequest<UserProfileResponse>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },
};

export const workspacesApi = {
  getCurrent() {
    return apiRequest<Workspace>('/workspaces/current');
  },

  updateCurrent(name: string) {
    return apiRequest<Workspace>('/workspaces/current', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },
};

export const templatesApi = {
  list() {
    return apiRequest<ProjectTemplate[]>('/templates');
  },
};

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

export const demoApi = {
  load() {
    return apiRequest<DemoLoadSummary>('/demo/load', { method: 'POST' });
  },

  reset() {
    return apiRequest<DemoResetSummary>('/demo/reset', { method: 'POST' });
  },
};
