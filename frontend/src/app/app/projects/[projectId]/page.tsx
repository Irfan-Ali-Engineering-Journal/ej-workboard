'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ProjectHeaderWithTabs } from '@/components/domain/project-tabs';
import { ProjectRoleBadge, RoleBadge } from '@/components/domain/status-badges';
import { TaskTable } from '@/components/domain/task-table';
import { useAuthSession } from '@/components/providers/app-providers';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/form-controls';
import { EmptyState, ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiRequestError } from '@/lib/api-client';
import {
  useAddProjectMemberMutation,
  useCreateTaskMutation,
  useProjectMembersQuery,
  useProjectQuery,
  useProjectTasksQuery,
  useTeamMembersQuery,
} from '@/lib/queries/workboard';

const createTaskSchema = z.object({
  title: z.string().min(2, 'Title must be at least 2 characters'),
  description: z.string().optional(),
  type: z.enum(['TASK', 'BUG', 'FEATURE']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  assigneeId: z.string().optional(),
});

type CreateTaskValues = z.infer<typeof createTaskSchema>;

export default function ProjectOverviewPage() {
  const params = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const projectId = params?.projectId ?? '';
  const activeTab = searchParams.get('tab') === 'members' ? 'members' : 'overview';

  const { role, user } = useAuthSession();
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(projectId);
  const { data: members } = useProjectMembersQuery(projectId);
  const { data: tasks } = useProjectTasksQuery(projectId);
  const { data: workspaceMembers } = useTeamMembersQuery();

  const createTaskMutation = useCreateTaskMutation(projectId);
  const addMemberMutation = useAddProjectMemberMutation(projectId);

  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [selectedWorkspaceMemberId, setSelectedWorkspaceMemberId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTaskValues>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      type: 'TASK',
      priority: 'MEDIUM',
      assigneeId: '',
    },
  });

  if (isLoading) return <LoadingState label="Loading project..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load project'}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!project) {
    return (
      <EmptyState
        title="Project not accessible"
        description="You do not have access to this project or it does not exist."
      />
    );
  }

  const canManageMembers =
    role === 'ADMIN' ||
    (role === 'PROJECT_MANAGER' && project.callerProjectRole === 'MANAGER');

  const canAssignOthers =
    role === 'ADMIN' || project.callerProjectRole === 'MANAGER';

  const onCreateTask = async (values: CreateTaskValues) => {
    setActionError(null);
    setNotice(null);
    try {
      const created = await createTaskMutation.mutateAsync({
        title: values.title,
        description: values.description || undefined,
        type: values.type,
        priority: values.priority,
        assigneeId: values.assigneeId || null,
      });
      setNotice(`Created task ${created.code}: ${created.title}.`);
      reset();
      setTaskDialogOpen(false);
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Failed to create task',
      );
    }
  };

  const onAddMember = async () => {
    if (!selectedWorkspaceMemberId) return;
    setActionError(null);
    setNotice(null);
    try {
      await addMemberMutation.mutateAsync({
        workspaceMemberId: selectedWorkspaceMemberId,
        projectRole: 'MEMBER',
      });
      setNotice('Member added to project.');
      setSelectedWorkspaceMemberId('');
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Failed to add member',
      );
    }
  };

  return (
    <div className="space-y-6">
      <ProjectHeaderWithTabs
        project={project}
        actions={
          <Button size="sm" onClick={() => setTaskDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        }
      />

      {notice ? <StatusBanner tone="success" message={notice} /> : null}
      {actionError ? <StatusBanner tone="warning" message={actionError} /> : null}

      {activeTab === 'members' ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Project Members</CardTitle>
              <CardDescription>
                Active members assigned to {project.key}. Assignees must be active project members.
              </CardDescription>
            </div>
            {canManageMembers ? (
              <div className="flex items-center gap-2">
                <Select
                  value={selectedWorkspaceMemberId}
                  onChange={(e) => setSelectedWorkspaceMemberId(e.target.value)}
                  className="w-56"
                >
                  <option value="">Select workspace member...</option>
                  {(workspaceMembers ?? [])
                    .filter((wm) => wm.status !== 'INACTIVE')
                    .map((wm) => (
                      <option key={wm.id} value={wm.id}>
                        {wm.user.name} ({wm.role})
                      </option>
                    ))}
                </Select>
                <Button
                  size="sm"
                  disabled={!selectedWorkspaceMemberId || addMemberMutation.isPending}
                  onClick={() => void onAddMember()}
                >
                  Add
                </Button>
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {!canManageMembers ? (
              <StatusBanner
                tone="info"
                message="Only Admins or the assigned Project Manager for this project can manage project members."
              />
            ) : null}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Workspace Role</TableHead>
                  <TableHead>Project Role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(members ?? []).map((pm) => (
                  <TableRow key={pm.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <InitialsAvatar name={pm.user.name} size="xs" />
                        <span className="font-medium text-slate-900">
                          {pm.user.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {pm.user.email}
                    </TableCell>
                    <TableCell>
                      <RoleBadge role={pm.workspaceRole} />
                    </TableCell>
                    <TableCell>
                      <ProjectRoleBadge role={pm.projectRole} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Backlog', value: project.taskCounts.backlog },
              { label: 'Todo', value: project.taskCounts.todo },
              { label: 'In Progress', value: project.taskCounts.inProgress },
              { label: 'In Review', value: project.taskCounts.inReview },
              { label: 'Done', value: project.taskCounts.done },
            ].map((item) => (
              <Card key={item.label}>
                <CardHeader className="pb-2">
                  <CardDescription>{item.label}</CardDescription>
                  <CardTitle className="text-xl">{item.value}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Project Tasks</CardTitle>
              <CardDescription>
                All tasks tracked in {project.name}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!tasks || tasks.length === 0 ? (
                <EmptyState
                  title="No tasks yet"
                  description="Create the first task to start tracking work on this project."
                />
              ) : (
                <TaskTable tasks={tasks} />
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog
        open={taskDialogOpen}
        onClose={() => setTaskDialogOpen(false)}
        title={`New Task in ${project.key}`}
        description="Assignees must be active members of this project."
      >
        <form onSubmit={handleSubmit(onCreateTask)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input id="task-title" placeholder="Implement..." {...register('title')} />
            {errors.title ? (
              <p className="text-xs text-red-600">{errors.title.message}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-type">Type</Label>
              <Select id="task-type" {...register('type')}>
                <option value="TASK">Task</option>
                <option value="BUG">Bug</option>
                <option value="FEATURE">Feature</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <Select id="task-priority" {...register('priority')}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-assignee">Assignee</Label>
            <Select id="task-assignee" {...register('assigneeId')}>
              <option value="">Unassigned</option>
              {canAssignOthers ? (
                (members ?? []).map((pm) => (
                  <option key={pm.user.id} value={pm.user.id}>
                    {pm.user.name}
                  </option>
                ))
              ) : user ? (
                <option value={user.id}>{user.name} (Self)</option>
              ) : null}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc">Description</Label>
            <Textarea id="task-desc" {...register('description')} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTaskDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createTaskMutation.isPending}>
              {createTaskMutation.isPending ? 'Creating...' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
