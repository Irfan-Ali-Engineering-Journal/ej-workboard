'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTypeBadge,
} from '@/components/domain/status-badges';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, Textarea } from '@/components/ui/form-controls';
import { EmptyState, ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { ApiRequestError } from '@/lib/api-client';
import {
  useCreateCommentMutation,
  useTaskActivityQuery,
  useTaskCommentsQuery,
  useTaskQuery,
  useUpdateTaskStatusMutation,
} from '@/lib/queries/workboard';
import { formatShortDate } from '@/lib/utils';
import type { TaskStatus } from '@/types/domain';

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(4000),
});

type CommentValues = z.infer<typeof commentSchema>;

export default function TaskDetailPage() {
  const params = useParams<{ taskId: string }>();
  const taskId = params?.taskId ?? '';
  const { role, user } = useAuthSession();

  const { data: task, isLoading, isError, error, refetch } = useTaskQuery(taskId);
  const {
    data: comments,
    isLoading: commentsLoading,
    isError: commentsError,
  } = useTaskCommentsQuery(taskId);
  const {
    data: activity,
    isLoading: activityLoading,
    isError: activityError,
  } = useTaskActivityQuery(taskId);

  const statusMutation = useUpdateTaskStatusMutation(taskId);
  const commentMutation = useCreateCommentMutation(taskId);

  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CommentValues>({
    resolver: zodResolver(commentSchema),
  });

  if (isLoading) return <LoadingState label="Loading task..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load task'}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!task) {
    return (
      <EmptyState
        title="Task not found"
        description="The requested task does not exist or is not accessible."
      />
    );
  }

  const canChangeStatus =
    role === 'ADMIN' ||
    role === 'PROJECT_MANAGER' ||
    task.assignee?.id === user?.id;

  const onStatusChange = async (nextStatus: TaskStatus) => {
    setStatusError(null);
    setStatusSuccess(null);
    try {
      await statusMutation.mutateAsync(nextStatus);
      setStatusSuccess(`Updated status to ${nextStatus}.`);
    } catch (err) {
      setStatusError(
        err instanceof ApiRequestError ? err.message : 'Failed to update status',
      );
    }
  };

  const onCommentSubmit = async (values: CommentValues) => {
    setCommentError(null);
    try {
      await commentMutation.mutateAsync(values.body);
      reset();
    } catch (err) {
      setCommentError(
        err instanceof ApiRequestError ? err.message : 'Failed to post comment',
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${task.code}: ${task.title}`}
        description={`${task.projectName} · Reported by ${task.reporter.name}`}
        actions={
          <Link href={`/app/projects/${task.projectId}/board`}>
            <Button variant="outline" size="sm">
              Back to Board
            </Button>
          </Link>
        }
      />

      {statusError ? <StatusBanner tone="warning" message={statusError} /> : null}
      {statusSuccess ? <StatusBanner tone="success" message={statusSuccess} /> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {task.description ?? 'No description provided.'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Comments</CardTitle>
              <CardDescription>Discussion thread for {task.code}.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {commentError ? (
                <StatusBanner tone="warning" message={commentError} />
              ) : null}

              {commentsLoading ? (
                <p className="text-sm text-slate-500">Loading comments...</p>
              ) : commentsError ? (
                <StatusBanner
                  tone="warning"
                  message="Unable to load comments for this task."
                />
              ) : !comments || comments.length === 0 ? (
                <p className="text-sm text-slate-500">No comments yet.</p>
              ) : (
                <div className="space-y-4">
                  {comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="flex items-start gap-3 rounded-md border border-slate-100 bg-slate-50/60 p-3.5"
                    >
                      <InitialsAvatar name={comment.author.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {comment.author.name}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatShortDate(comment.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                          {comment.body}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit(onCommentSubmit)} className="space-y-2 pt-2">
                <Textarea
                  placeholder="Write a comment..."
                  {...register('body')}
                />
                {errors.body ? (
                  <p className="text-xs text-red-600">{errors.body.message}</p>
                ) : null}
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={commentMutation.isPending}
                  >
                    {commentMutation.isPending ? 'Posting...' : 'Post Comment'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity</CardTitle>
              <CardDescription>Immutable audit timeline.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {activityLoading ? (
                <p className="text-sm text-slate-500">Loading activity...</p>
              ) : activityError ? (
                <StatusBanner
                  tone="warning"
                  message="Unable to load activity history."
                />
              ) : !activity || activity.length === 0 ? (
                <p className="text-sm text-slate-500">No recorded activity yet.</p>
              ) : (
                activity.map((entry) => (
                  <div key={entry.id} className="flex items-center gap-3 text-xs">
                    <InitialsAvatar name={entry.actor.name} size="xs" />
                    <span className="font-semibold text-slate-900">
                      {entry.actor.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-600">
                      {entry.action}
                    </span>
                    <span className="ml-auto text-slate-400">
                      {formatShortDate(entry.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Type</span>
              <TaskTypeBadge type={task.type} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Priority</span>
              <TaskPriorityBadge priority={task.priority} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Status</span>
              {canChangeStatus ? (
                <Select
                  value={task.status}
                  disabled={statusMutation.isPending}
                  onChange={(e) => void onStatusChange(e.target.value as TaskStatus)}
                  className="h-8 w-40 text-xs"
                >
                  <option value="BACKLOG">Backlog</option>
                  <option value="TODO">Todo</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="DONE">Done</option>
                </Select>
              ) : (
                <TaskStatusBadge status={task.status} />
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Assignee</span>
              {task.assignee ? (
                <div className="flex items-center gap-2">
                  <InitialsAvatar name={task.assignee.name} size="xs" />
                  <span className="font-medium text-slate-900">
                    {task.assignee.name}
                  </span>
                </div>
              ) : (
                <span className="text-slate-400">Unassigned</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Reporter</span>
              <div className="flex items-center gap-2">
                <InitialsAvatar name={task.reporter.name} size="xs" />
                <span className="font-medium text-slate-900">
                  {task.reporter.name}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Due Date</span>
              <span className="text-slate-700">
                {formatShortDate(task.dueDate)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
