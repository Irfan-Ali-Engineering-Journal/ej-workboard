'use client';

import { useMemo, useState } from 'react';
import { TaskTable } from '@/components/domain/task-table';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/form-controls';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-views';
import { useMyTasksQuery } from '@/lib/queries/workboard';
import type { TaskPriority, TaskStatus } from '@/types/domain';

export default function MyTasksPage() {
  const { user } = useAuthSession();
  const { data: tasks, isLoading, isError, error, refetch } = useMyTasksQuery();
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');

  const filtered = useMemo(() => {
    return (tasks ?? []).filter((t) => {
      const okStatus = statusFilter === 'ALL' || t.status === statusFilter;
      const okPriority =
        priorityFilter === 'ALL' || t.priority === priorityFilter;
      return okStatus && okPriority;
    });
  }, [tasks, statusFilter, priorityFilter]);

  if (isLoading) return <LoadingState label="Loading your tasks..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load tasks'}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Tasks"
        description={`Tasks assigned to ${user?.name ?? 'you'} across active projects.`}
      />

      <div className="flex flex-wrap gap-3">
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TaskStatus)}
          className="w-40"
        >
          <option value="ALL">All Statuses</option>
          <option value="BACKLOG">Backlog</option>
          <option value="TODO">Todo</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="DONE">Done</option>
        </Select>
        <Select
          value={priorityFilter}
          onChange={(e) =>
            setPriorityFilter(e.target.value as 'ALL' | TaskPriority)
          }
          className="w-40"
        >
          <option value="ALL">All Priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No assigned tasks match"
                description="Adjust your filters or pick up a task from a project board."
              />
            </div>
          ) : (
            <TaskTable tasks={filtered} showProject />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
