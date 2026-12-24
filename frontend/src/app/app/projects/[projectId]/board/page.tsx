'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ProjectHeaderWithTabs } from '@/components/domain/project-tabs';
import {
  TASK_STATUS_LABEL,
  TaskPriorityBadge,
  TaskTypeBadge,
} from '@/components/domain/status-badges';
import { useAuthSession } from '@/components/providers/app-providers';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { ApiRequestError } from '@/lib/api-client';
import {
  useMoveTaskMutation,
  useProjectQuery,
  useProjectTasksQuery,
} from '@/lib/queries/workboard';
import { cn, formatShortDate } from '@/lib/utils';
import type { TaskStatus } from '@/types/domain';

const COLUMNS: TaskStatus[] = [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'DONE',
];

export default function ProjectBoardPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params?.projectId ?? '';
  const { role, user } = useAuthSession();

  const { data: project, isLoading: projLoading } = useProjectQuery(projectId);
  const {
    data: tasks,
    isLoading: tasksLoading,
    isError,
    error,
    refetch,
  } = useProjectTasksQuery(projectId);
  const moveMutation = useMoveTaskMutation(projectId);

  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  if (projLoading || tasksLoading) {
    return <LoadingState label="Loading Kanban board..." />;
  }
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load board'}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!project) {
    return (
      <EmptyState
        title="Project not accessible"
        description="You do not have access to this project's board."
      />
    );
  }

  const isManagerOrAdmin =
    role === 'ADMIN' || project.callerProjectRole === 'MANAGER';

  const handleDrop = async (targetStatus: TaskStatus, targetIndex: number) => {
    setDragOverColumn(null);
    if (!draggingTaskId) return;
    const taskId = draggingTaskId;
    setDraggingTaskId(null);
    setMoveError(null);

    try {
      await moveMutation.mutateAsync({
        taskId,
        status: targetStatus,
        position: targetIndex,
      });
    } catch (err) {
      setMoveError(
        err instanceof ApiRequestError
          ? err.message
          : 'Failed to move task; reverted to previous state.',
      );
    }
  };

  return (
    <div className="space-y-6">
      <ProjectHeaderWithTabs project={project} />

      <StatusBanner
        tone="info"
        message={
          isManagerOrAdmin
            ? 'Drag and drop any card between columns or within a column to persist status and ordering.'
            : `Member board mode: you can drag and drop tasks assigned to ${user?.name ?? 'you'}. Unauthorized moves are rejected and rolled back.`
        }
      />

      {moveError ? <StatusBanner tone="warning" message={moveError} /> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLUMNS.map((status) => {
          const columnTasks = (tasks ?? [])
            .filter((t) => t.status === status)
            .sort((a, b) => a.position - b.position);

          return (
            <div
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverColumn(status);
              }}
              onDragLeave={() => setDragOverColumn(null)}
              onDrop={(e) => {
                e.preventDefault();
                void handleDrop(status, columnTasks.length);
              }}
              className={cn(
                'flex min-h-[260px] flex-col rounded-lg border p-3 transition-colors',
                dragOverColumn === status
                  ? 'border-slate-900 bg-slate-200/70'
                  : 'border-slate-200 bg-slate-100/70',
              )}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {TASK_STATUS_LABEL[status]}
                </h2>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-sm">
                  {columnTasks.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {columnTasks.length === 0 ? (
                  <div className="rounded-md border border-dashed border-slate-300 bg-white/50 px-3 py-6 text-center text-xs text-slate-400">
                    Drop task here
                  </div>
                ) : (
                  columnTasks.map((task, index) => {
                    const canMove =
                      isManagerOrAdmin || task.assignee?.id === user?.id;
                    return (
                      <div
                        key={task.id}
                        draggable={canMove}
                        onDragStart={() => {
                          setDraggingTaskId(task.id);
                          setMoveError(null);
                        }}
                        onDragEnd={() => {
                          setDraggingTaskId(null);
                          setDragOverColumn(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleDrop(status, index);
                        }}
                        className={cn(
                          canMove ? 'cursor-grab active:cursor-grabbing' : '',
                          draggingTaskId === task.id ? 'opacity-50' : '',
                        )}
                      >
                        <Link href={`/app/tasks/${task.id}`} className="block">
                          <Card className="transition-shadow hover:shadow-md">
                            <CardContent className="space-y-2.5 p-3.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-semibold text-slate-500">
                                  {task.code}
                                </span>
                                <TaskTypeBadge type={task.type} />
                              </div>
                              <p className="line-clamp-2 text-sm font-medium text-slate-900">
                                {task.title}
                              </p>
                              <div className="flex items-center justify-between pt-1">
                                <TaskPriorityBadge priority={task.priority} />
                                {task.assignee ? (
                                  <InitialsAvatar
                                    name={task.assignee.name}
                                    size="xs"
                                  />
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    Unassigned
                                  </span>
                                )}
                              </div>
                              {task.dueDate ? (
                                <p className="text-[11px] text-slate-400">
                                  Due {formatShortDate(task.dueDate)}
                                </p>
                              ) : null}
                            </CardContent>
                          </Card>
                        </Link>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
