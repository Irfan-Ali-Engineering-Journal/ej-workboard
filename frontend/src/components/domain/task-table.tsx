import Link from 'next/link';
import {
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTypeBadge,
} from '@/components/domain/status-badges';
import { InitialsAvatar } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatShortDate } from '@/lib/utils';
import type { Task } from '@/types/domain';

export function TaskTable({
  tasks,
  showProject = false,
}: {
  tasks: Task[];
  showProject?: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Key</TableHead>
          <TableHead>Title</TableHead>
          {showProject ? <TableHead>Project</TableHead> : null}
          <TableHead>Type</TableHead>
          <TableHead>Priority</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Assignee</TableHead>
          <TableHead>Due</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tasks.map((task) => (
          <TableRow key={task.id}>
            <TableCell className="font-mono text-xs font-medium text-slate-500">
              <Link
                href={`/app/tasks/${task.id}`}
                className="hover:text-slate-900 hover:underline"
              >
                {task.code}
              </Link>
            </TableCell>
            <TableCell className="max-w-xs font-medium text-slate-900">
              <Link
                href={`/app/tasks/${task.id}`}
                className="line-clamp-1 hover:underline"
              >
                {task.title}
              </Link>
            </TableCell>
            {showProject ? (
              <TableCell className="text-xs text-slate-500">
                <Link
                  href={`/app/projects/${task.projectId}`}
                  className="hover:underline"
                >
                  {task.projectKey}
                </Link>
              </TableCell>
            ) : null}
            <TableCell>
              <TaskTypeBadge type={task.type} />
            </TableCell>
            <TableCell>
              <TaskPriorityBadge priority={task.priority} />
            </TableCell>
            <TableCell>
              <TaskStatusBadge status={task.status} />
            </TableCell>
            <TableCell>
              {task.assignee ? (
                <div className="flex items-center gap-2">
                  <InitialsAvatar name={task.assignee.name} size="xs" />
                  <span className="text-xs text-slate-700">
                    {task.assignee.name}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-slate-400">Unassigned</span>
              )}
            </TableCell>
            <TableCell className="text-xs text-slate-500">
              {formatShortDate(task.dueDate)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
