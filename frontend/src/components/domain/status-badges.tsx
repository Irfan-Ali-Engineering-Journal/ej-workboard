import { Badge } from '@/components/ui/badge';
import type {
  ProjectMemberRole,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@/types/domain';

export function RoleBadge({ role }: { role: WorkspaceRole }) {
  if (role === 'ADMIN') return <Badge variant="indigo">Admin</Badge>;
  if (role === 'PROJECT_MANAGER') return <Badge variant="blue">Project Manager</Badge>;
  return <Badge variant="neutral">Member</Badge>;
}

export function ProjectRoleBadge({ role }: { role: ProjectMemberRole }) {
  return role === 'MANAGER' ? (
    <Badge variant="blue">Manager</Badge>
  ) : (
    <Badge variant="neutral">Member</Badge>
  );
}

export function TaskTypeBadge({ type }: { type: TaskType }) {
  if (type === 'BUG') return <Badge variant="red">Bug</Badge>;
  if (type === 'FEATURE') return <Badge variant="indigo">Feature</Badge>;
  return <Badge variant="neutral">Task</Badge>;
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === 'CRITICAL') return <Badge variant="red">Critical</Badge>;
  if (priority === 'HIGH') return <Badge variant="amber">High</Badge>;
  if (priority === 'MEDIUM') return <Badge variant="blue">Medium</Badge>;
  return <Badge variant="neutral">Low</Badge>;
}

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  BACKLOG: 'Backlog',
  TODO: 'Todo',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done',
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const variant =
    status === 'DONE'
      ? 'emerald'
      : status === 'IN_PROGRESS'
        ? 'blue'
        : status === 'IN_REVIEW'
          ? 'amber'
          : 'neutral';
  return <Badge variant={variant}>{TASK_STATUS_LABEL[status]}</Badge>;
}
