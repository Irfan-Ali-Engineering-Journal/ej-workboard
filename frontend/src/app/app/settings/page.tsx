'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/form-controls';
import { ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { ApiRequestError } from '@/lib/api-client';
import {
  useLoadDemoMutation,
  useResetDemoMutation,
  useUpdateWorkspaceMutation,
  useWorkspaceSettingsQuery,
} from '@/lib/queries/workboard';

const settingsSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(120),
});

type SettingsValues = z.infer<typeof settingsSchema>;

export default function SettingsPage() {
  const { role } = useAuthSession();
  const { data: workspace, isLoading, isError, error, refetch } =
    useWorkspaceSettingsQuery();
  const updateMutation = useUpdateWorkspaceMutation();
  const loadDemoMutation = useLoadDemoMutation();
  const resetDemoMutation = useResetDemoMutation();

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
  });

  useEffect(() => {
    if (workspace?.name) {
      reset({ name: workspace.name });
    }
  }, [workspace?.name, reset]);

  if (role !== 'ADMIN') {
    return (
      <div className="space-y-6">
        <PageHeader title="Workspace Settings" />
        <StatusBanner
          tone="warning"
          message="Only workspace Admins can view or modify workspace settings and demo data (enforced by backend 403 Forbidden)."
        />
      </div>
    );
  }

  if (isLoading) return <LoadingState label="Loading workspace settings..." />;
  if (isError) {
    return (
      <ErrorState
        message={
          error instanceof Error ? error.message : 'Failed to load settings'
        }
        onRetry={() => void refetch()}
      />
    );
  }

  const onSave = async (values: SettingsValues) => {
    setNotice(null);
    setErrorMsg(null);
    try {
      await updateMutation.mutateAsync(values.name);
      setNotice('Workspace settings saved.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiRequestError
          ? err.message
          : 'Failed to update workspace settings',
      );
    }
  };

  const onLoadDemo = async () => {
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await loadDemoMutation.mutateAsync();
      setNotice(
        `Demo data loaded: ${res.projects} projects, ${res.tasks} tasks, ${res.users} demo users.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiRequestError ? err.message : 'Failed to load demo data',
      );
    }
  };

  const onConfirmReset = async () => {
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await resetDemoMutation.mutateAsync();
      setConfirmResetOpen(false);
      setNotice(
        `Demo reset complete. Removed ${res.deleted.projects} demo projects, ${res.deleted.tasks} demo tasks, ${res.deleted.comments} demo comments, ${res.deleted.activityLogs} demo activity logs, and ${res.deleted.users} demo users. All real and template-created records were preserved.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiRequestError ? err.message : 'Failed to reset demo data',
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workspace Settings"
        description="Admin-only workspace configuration and deterministic demo dataset controls."
      />

      {notice ? <StatusBanner tone="success" message={notice} /> : null}
      {errorMsg ? <StatusBanner tone="warning" message={errorMsg} /> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>General</CardTitle>
            <CardDescription>
              Update your workspace display name. Slug: <code>{workspace?.slug}</code>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSave)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ws-name">Workspace Name</Label>
                <Input id="ws-name" {...register('name')} />
                {errors.name ? (
                  <p className="text-xs text-red-600">{errors.name.message}</p>
                ) : null}
              </div>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Demo Data Management</CardTitle>
            <CardDescription>
              Load deterministic demo records or reset only explicitly marked demo data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <StatusBanner
              tone="info"
              message="Reset removes ONLY records explicitly marked as demo data (isDemo = true). Manually created and template-generated projects and tasks are never deleted."
            />
            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                disabled={loadDemoMutation.isPending}
                onClick={() => void onLoadDemo()}
              >
                {loadDemoMutation.isPending ? 'Loading...' : 'Load Demo Data'}
              </Button>
              <Button
                variant="destructive"
                disabled={resetDemoMutation.isPending}
                onClick={() => setConfirmResetOpen(true)}
              >
                Reset Demo Data
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Confirm Demo Data Reset"
        description="Only records explicitly marked as demo data will be removed."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            This action deletes demo users, demo projects, demo tasks, demo
            comments, and demo activity logs inside this workspace. Your
            workspace, Admin account, manually created projects/tasks, and
            template-created projects/tasks will remain untouched.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmResetOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={resetDemoMutation.isPending}
              onClick={() => void onConfirmReset()}
            >
              {resetDemoMutation.isPending ? 'Resetting...' : 'Confirm Reset'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
