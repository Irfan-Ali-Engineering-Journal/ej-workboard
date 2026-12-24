'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { RoleBadge } from '@/components/domain/status-badges';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { EmptyState, ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiRequestError } from '@/lib/api-client';
import {
  useCreateInvitationMutation,
  useInvitationsQuery,
  useProjectsQuery,
  useRevokeInvitationMutation,
} from '@/lib/queries/workboard';
import { formatShortDate } from '@/lib/utils';

const inviteSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  role: z.enum(['ADMIN', 'PROJECT_MANAGER', 'MEMBER']),
  projectId: z.string().optional(),
});

type InviteValues = z.infer<typeof inviteSchema>;

export default function InvitationsPage() {
  const { role } = useAuthSession();
  const { data: invitations, isLoading, isError, error, refetch } = useInvitationsQuery();
  const { data: projects } = useProjectsQuery({ status: 'ACTIVE' });
  const createMutation = useCreateInvitationMutation();
  const revokeMutation = useRevokeInvitationMutation();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: 'MEMBER', projectId: '' },
  });

  if (role !== 'ADMIN') {
    return (
      <div className="space-y-6">
        <PageHeader title="Invitations" />
        <StatusBanner
          tone="warning"
          message="Only workspace Admins can generate or manage invitation links."
        />
      </div>
    );
  }

  if (isLoading) return <LoadingState label="Loading invitations..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load invitations'}
        onRetry={() => void refetch()}
      />
    );
  }

  const onCreateInvite = async (values: InviteValues) => {
    setActionError(null);
    setCreatedUrl(null);
    try {
      const res = await createMutation.mutateAsync({
        email: values.email,
        role: values.role,
        ...(values.projectId
          ? {
              projectAssignments: [
                {
                  projectId: values.projectId,
                  projectRole:
                    values.role === 'PROJECT_MANAGER' ? 'MANAGER' : 'MEMBER',
                },
              ],
            }
          : {}),
      });
      setCreatedUrl(res.inviteUrl);
      reset();
      setDialogOpen(false);
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Failed to create invite',
      );
    }
  };

  const onRevoke = async (id: string) => {
    setActionError(null);
    try {
      await revokeMutation.mutateAsync(id);
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Failed to revoke invite',
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invitations"
        description="Generate manually shareable, single-use invitation links with pre-assigned roles."
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Invite Link
          </Button>
        }
      />

      {createdUrl ? (
        <StatusBanner
          tone="success"
          message={`Share this single-use link manually (shown once): ${createdUrl}`}
        />
      ) : null}
      {actionError ? <StatusBanner tone="warning" message={actionError} /> : null}

      <Card>
        <CardContent className="p-0">
          {!invitations || invitations.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No invitations"
                description="Create a single-use invitation link to onboard a teammate."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Project Assignments</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="text-xs font-medium text-slate-900">
                      {inv.email ?? '—'}
                    </TableCell>
                    <TableCell>
                      <RoleBadge role={inv.role} />
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          inv.status === 'PENDING'
                            ? 'amber'
                            : inv.status === 'ACCEPTED'
                              ? 'emerald'
                              : 'neutral'
                        }
                      >
                        {inv.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {inv.projectAssignments.length === 0
                        ? 'None'
                        : inv.projectAssignments
                            .map((pa) => `${pa.projectKey} (${pa.projectRole})`)
                            .join(', ')}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {formatShortDate(inv.expiresAt)}
                    </TableCell>
                    <TableCell>
                      {inv.status === 'PENDING' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={revokeMutation.isPending}
                          onClick={() => void onRevoke(inv.id)}
                        >
                          Revoke
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Create Invitation Link"
        description="Single-use link; raw token is shown once upon creation. Project Manager invites require 1 project."
      >
        <form onSubmit={handleSubmit(onCreateInvite)} className="space-y-4">
          {actionError ? <StatusBanner tone="warning" message={actionError} /> : null}

          <div className="space-y-1.5">
            <Label htmlFor="invite-email">Invitee Email</Label>
            <Input
              id="invite-email"
              type="email"
              placeholder="teammate@company.com"
              {...register('email')}
            />
            {errors.email ? (
              <p className="text-xs text-red-600">{errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-role">Workspace Role</Label>
            <Select id="invite-role" {...register('role')}>
              <option value="MEMBER">Member</option>
              <option value="PROJECT_MANAGER">Project Manager</option>
              <option value="ADMIN">Admin</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-project">Pre-assigned Project</Label>
            <Select id="invite-project" {...register('projectId')}>
              <option value="">None</option>
              {(projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Generating...' : 'Generate Link'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
