'use client';

import Link from 'next/link';
import { useState } from 'react';
import { RoleBadge } from '@/components/domain/status-badges';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/form-controls';
import { ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiRequestError } from '@/lib/api-client';
import {
  useRemoveMemberMutation,
  useTeamMembersQuery,
  useUpdateMemberRoleMutation,
} from '@/lib/queries/workboard';
import type { WorkspaceRole } from '@/types/domain';

export default function TeamPage() {
  const { role } = useAuthSession();
  const { data: members, isLoading, isError, error, refetch } = useTeamMembersQuery();
  const updateRoleMutation = useUpdateMemberRoleMutation();
  const removeMutation = useRemoveMemberMutation();
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  if (isLoading) return <LoadingState label="Loading workspace team..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load team'}
        onRetry={() => void refetch()}
      />
    );
  }

  const onRoleChange = async (memberId: string, nextRole: WorkspaceRole) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateRoleMutation.mutateAsync({ memberId, role: nextRole });
      setActionSuccess('Updated workspace member role.');
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Failed to update role',
      );
    }
  };

  const onRemove = async (memberId: string) => {
    setActionError(null);
    setActionSuccess(null);
    try {
      await removeMutation.mutateAsync(memberId);
      setActionSuccess('Deactivated workspace member.');
    } catch (err) {
      setActionError(
        err instanceof ApiRequestError ? err.message : 'Failed to remove member',
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description="Workspace members, roles, and project assignments."
        actions={
          role === 'ADMIN' ? (
            <Link href="/app/invitations">
              <Button size="sm">Manage Invitations</Button>
            </Link>
          ) : null
        }
      />

      {role !== 'ADMIN' ? (
        <StatusBanner
          tone="info"
          message="Workspace role changes and member removal are restricted to Admins."
        />
      ) : null}
      {actionError ? <StatusBanner tone="warning" message={actionError} /> : null}
      {actionSuccess ? <StatusBanner tone="success" message={actionSuccess} /> : null}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Projects</TableHead>
                {role === 'ADMIN' ? <TableHead>Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(members ?? []).map((member) => {
                const isActive = member.status ? member.status === 'ACTIVE' : Boolean(member.isActive);
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <InitialsAvatar name={member.user.name} size="xs" />
                        <span className="font-medium text-slate-900">
                          {member.user.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {member.user.email}
                    </TableCell>
                    <TableCell>
                      {role === 'ADMIN' && isActive ? (
                        <Select
                          value={member.role}
                          disabled={updateRoleMutation.isPending}
                          onChange={(e) =>
                            void onRoleChange(
                              member.id,
                              e.target.value as WorkspaceRole,
                            )
                          }
                          className="h-8 w-40 text-xs"
                        >
                          <option value="ADMIN">Admin</option>
                          <option value="PROJECT_MANAGER">Project Manager</option>
                          <option value="MEMBER">Member</option>
                        </Select>
                      ) : (
                        <RoleBadge role={member.role} />
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={isActive ? 'emerald' : 'neutral'}>
                        {isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {member.role === 'PROJECT_MANAGER'
                        ? `${member.managedProjectId ? '1 managed' : '0 managed'} · ${member.assignedProjectCount} total`
                        : `${member.assignedProjectCount} assigned`}
                    </TableCell>
                    {role === 'ADMIN' ? (
                      <TableCell>
                        {isActive ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={removeMutation.isPending}
                            onClick={() => void onRemove(member.id)}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
