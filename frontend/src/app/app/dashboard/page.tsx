'use client';

import Link from 'next/link';
import { RoleBadge } from '@/components/domain/status-badges';
import { TaskTable } from '@/components/domain/task-table';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-views';
import { useDashboardQuery } from '@/lib/queries/workboard';
import { formatShortDate } from '@/lib/utils';

export default function DashboardPage() {
  const { role, user } = useAuthSession();
  const { data, isLoading, isError, error, refetch } = useDashboardQuery();

  if (isLoading) return <LoadingState label="Loading dashboard..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load dashboard'}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data || !user) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user.name.split(' ')[0]}`}
        description={
          role === 'ADMIN'
            ? 'Workspace-wide summary of projects, overdue work, upcoming due dates, and activity.'
            : role === 'PROJECT_MANAGER'
              ? 'Metrics and tasks scoped strictly to your single active managed project.'
              : 'Your assigned projects, personal due/overdue tasks, and project activity.'
        }
        actions={<RoleBadge role={role} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="pb-2">
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-2xl font-bold">{stat.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500">{stat.helper}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Project Progress</CardTitle>
            <CardDescription>
              Completion breakdown across projects within your dashboard scope.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.projects.length === 0 ? (
              <EmptyState
                title="No projects in scope"
                description={
                  role === 'PROJECT_MANAGER'
                    ? 'You do not currently have an active managed project.'
                    : 'You have not been assigned to any active projects yet.'
                }
              />
            ) : (
              data.projects.map((project) => {
                const pct =
                  project.taskCounts.total > 0
                    ? Math.round(
                        (project.taskCounts.done / project.taskCounts.total) * 100,
                      )
                    : 0;
                return (
                  <Link
                    key={project.id}
                    href={`/app/projects/${project.id}`}
                    className="block rounded-md border border-slate-100 p-4 transition-colors hover:border-slate-300 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {project.key}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {project.name}
                        </span>
                        {project.isDemo ? <Badge variant="amber">Demo</Badge> : null}
                      </div>
                      <span className="text-xs font-medium text-slate-600">
                        {pct}% done ({project.taskCounts.done}/{project.taskCounts.total})
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-900 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest authorized events.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500">No recent activity yet.</p>
            ) : (
              data.recentActivity.map((item) => (
                <div key={item.id} className="flex items-start gap-3">
                  <InitialsAvatar name={item.actor.name} size="xs" />
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {item.actor.name}
                      </span>{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        {item.action}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatShortDate(item.createdAt)}
                    </p>
                    {item.taskId && item.taskCode ? (
                      <Link
                        href={`/app/tasks/${item.taskId}`}
                        className="mt-0.5 block truncate font-mono text-[11px] text-slate-500 hover:text-slate-900 hover:underline"
                      >
                        {item.taskCode} — {item.taskTitle}
                      </Link>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Overdue Tasks</CardTitle>
            <CardDescription>
              Open tasks past their due date within your scope.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.overdueTasks.length === 0 ? (
              <EmptyState
                title="No overdue tasks"
                description="Nothing is currently past its due date."
              />
            ) : (
              <TaskTable tasks={data.overdueTasks} showProject />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Due Dates</CardTitle>
            <CardDescription>
              Scheduled open tasks sorted by due date.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.upcomingDueTasks.length === 0 ? (
              <EmptyState
                title="No upcoming due dates"
                description="No open tasks have upcoming deadlines."
              />
            ) : (
              <TaskTable tasks={data.upcomingDueTasks} showProject />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
