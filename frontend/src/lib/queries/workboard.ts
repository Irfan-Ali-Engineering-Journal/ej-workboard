'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthSession } from '@/components/providers/app-providers';
import {
  activityApi,
  authApi,
  commentsApi,
  dashboardApi,
  demoApi,
  invitationsApi,
  membersApi,
  projectMembersApi,
  projectsApi,
  tasksApi,
  templatesApi,
  usersApi,
  workspacesApi,
} from '@/lib/api/repositories';
import type {
  ProjectMemberRole,
  ProjectStatus,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@/types/domain';

export function useProjectsQuery(params?: {
  status?: ProjectStatus;
  search?: string;
}) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['projects', params?.status ?? 'ALL', params?.search ?? ''],
    queryFn: () => projectsApi.list({ ...params, limit: 50 }),
    enabled: isAuthenticated,
    select: (res) => res.items,
  });
}

export function useProjectQuery(projectId: string) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: () => projectsApi.getById(projectId),
    enabled: isAuthenticated && Boolean(projectId),
  });
}

export function useTemplatesQuery() {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['templates'],
    queryFn: () => templatesApi.list(),
    enabled: isAuthenticated,
  });
}

export function useCreateProjectMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name: string;
      key: string;
      description?: string;
      templateId?: string;
    }) => projectsApi.create(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useProjectMembersQuery(projectId: string) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => projectMembersApi.list(projectId),
    enabled: isAuthenticated && Boolean(projectId),
  });
}

export function useAddProjectMemberMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      workspaceMemberId: string;
      projectRole?: ProjectMemberRole;
    }) => projectMembersApi.add(projectId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-members', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
    },
  });
}

export function useProjectTasksQuery(
  projectId: string,
  params?: {
    status?: TaskStatus;
    priority?: TaskPriority;
    type?: TaskType;
    assigneeId?: string;
    search?: string;
  },
) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['project-tasks', projectId, params ?? {}],
    queryFn: () => tasksApi.listByProject(projectId, { ...params, limit: 100 }),
    enabled: isAuthenticated && Boolean(projectId),
    select: (res) => res.items,
  });
}

export function useCreateTaskMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      title: string;
      description?: string | null;
      type: TaskType;
      priority: TaskPriority;
      status?: TaskStatus;
      assigneeId?: string | null;
      dueDate?: string | null;
    }) => tasksApi.create(projectId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-tasks', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
    },
  });
}

export function useTaskQuery(taskId: string) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['task', taskId],
    queryFn: () => tasksApi.getById(taskId),
    enabled: isAuthenticated && Boolean(taskId),
  });
}

export function useUpdateTaskStatusMutation(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: TaskStatus) => tasksApi.updateStatus(taskId, status),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['task', taskId] });
      void queryClient.invalidateQueries({
        queryKey: ['project-tasks', updated.projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['task-activity', taskId] });
    },
  });
}

export function useMoveTaskMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      status,
      position,
    }: {
      taskId: string;
      status: TaskStatus;
      position: number;
    }) => tasksApi.move(taskId, { status, position }),
    onMutate: async ({ taskId, status, position }) => {
      await queryClient.cancelQueries({
        queryKey: ['project-tasks', projectId],
      });
      const previousQueries = queryClient.getQueriesData<{ items: Task[] }>({
        queryKey: ['project-tasks', projectId],
      });

      queryClient.setQueriesData<{ items: Task[] }>(
        { queryKey: ['project-tasks', projectId] },
        (old) => {
          if (!old?.items) return old;
          const moving = old.items.find((t) => t.id === taskId);
          if (!moving) return old;

          const remaining = old.items.filter((t) => t.id !== taskId);
          const targetCol = remaining
            .filter((t) => t.status === status)
            .sort((a, b) => a.position - b.position);
          const clampedIdx = Math.max(0, Math.min(position, targetCol.length));
          targetCol.splice(clampedIdx, 0, { ...moving, status });

          const updatedTarget = targetCol.map((t, idx) => ({
            ...t,
            position: (idx + 1) * 100,
          }));
          const others = remaining.filter((t) => t.status !== status);
          return { ...old, items: [...others, ...updatedTarget] };
        },
      );

      return { previousQueries };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousQueries) {
        for (const [key, data] of context.previousQueries) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: (_data, _err, vars) => {
      void queryClient.invalidateQueries({
        queryKey: ['project-tasks', projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['task', vars.taskId] });
      void queryClient.invalidateQueries({
        queryKey: ['task-activity', vars.taskId],
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useTaskCommentsQuery(taskId: string) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['task-comments', taskId],
    queryFn: () => commentsApi.list(taskId),
    enabled: isAuthenticated && Boolean(taskId),
    select: (res) => res.items,
  });
}

export function useCreateCommentMutation(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => commentsApi.create(taskId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['task-activity', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useTaskActivityQuery(taskId: string) {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['task-activity', taskId],
    queryFn: () => activityApi.listByTask(taskId),
    enabled: isAuthenticated && Boolean(taskId),
    select: (res) => res.items,
  });
}

export function useMyTasksQuery() {
  const { isAuthenticated, user } = useAuthSession();
  return useQuery({
    queryKey: ['my-tasks', user?.id ?? ''],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      if (!user) return [];
      const projectsRes = await projectsApi.list({ status: 'ACTIVE', limit: 50 });
      const taskPages = await Promise.all(
        projectsRes.items.map((p) =>
          tasksApi.listByProject(p.id, { assigneeId: user.id, limit: 100 }),
        ),
      );
      return taskPages.flatMap((page) => page.items);
    },
  });
}

export function useTeamMembersQuery() {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['team-members'],
    queryFn: () => membersApi.list({ limit: 100 }),
    enabled: isAuthenticated,
    select: (res) => res.items,
  });
}

export function useUpdateMemberRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      memberId,
      role,
    }: {
      memberId: string;
      role: WorkspaceRole;
    }) => membersApi.updateRole(memberId, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['team-members'] });
    },
  });
}

export function useRemoveMemberMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => membersApi.remove(memberId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['team-members'] });
    },
  });
}

export function useInvitationsQuery() {
  const { isAuthenticated, role } = useAuthSession();
  return useQuery({
    queryKey: ['invitations'],
    queryFn: () => invitationsApi.list(),
    enabled: isAuthenticated && role === 'ADMIN',
  });
}

export function useCreateInvitationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      email: string;
      role: WorkspaceRole;
      expiresInHours?: number;
      projectAssignments?: Array<{
        projectId: string;
        projectRole?: ProjectMemberRole;
      }>;
    }) => invitationsApi.create(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invitations'] });
    },
  });
}

export function useRevokeInvitationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => invitationsApi.revoke(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invitations'] });
    },
  });
}

export function useChangePasswordMutation() {
  return useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(payload),
  });
}

export function useProfileQuery() {
  const { isAuthenticated } = useAuthSession();
  return useQuery({
    queryKey: ['profile'],
    queryFn: () => usersApi.getProfile(),
    enabled: isAuthenticated,
  });
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  const { updateUserName } = useAuthSession();
  return useMutation({
    mutationFn: (name: string) => usersApi.updateProfile(name),
    onSuccess: (updated) => {
      updateUserName(updated.name);
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

export function useWorkspaceSettingsQuery() {
  const { isAuthenticated, role } = useAuthSession();
  return useQuery({
    queryKey: ['workspace-settings'],
    queryFn: () => workspacesApi.getCurrent(),
    enabled: isAuthenticated && role === 'ADMIN',
  });
}

export function useUpdateWorkspaceMutation() {
  const queryClient = useQueryClient();
  const { updateWorkspaceName } = useAuthSession();
  return useMutation({
    mutationFn: (name: string) => workspacesApi.updateCurrent(name),
    onSuccess: (updated) => {
      updateWorkspaceName(updated.name);
      void queryClient.invalidateQueries({ queryKey: ['workspace-settings'] });
    },
  });
}

export function useLoadDemoMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => demoApi.load(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['team-members'] });
      void queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
    },
  });
}

export function useResetDemoMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => demoApi.reset(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['team-members'] });
      void queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
    },
  });
}

export function useDashboardQuery() {
  const { isAuthenticated, role, user } = useAuthSession();
  return useQuery({
    queryKey: ['dashboard', role, user?.id ?? ''],
    enabled: isAuthenticated && Boolean(user),
    queryFn: () => dashboardApi.get(),
  });
}
