'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { RoleBadge } from '@/components/domain/status-badges';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/form-controls';
import { ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { ApiRequestError } from '@/lib/api-client';
import {
  useChangePasswordMutation,
  useProfileQuery,
  useUpdateProfileMutation,
} from '@/lib/queries/workboard';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Display name must be at least 2 characters').max(120),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

export default function ProfilePage() {
  const { user, role, logout } = useAuthSession();
  const { data: profile, isLoading, isError, error, refetch } = useProfileQuery();
  const updateProfileMutation = useUpdateProfileMutation();
  const changePasswordMutation = useChangePasswordMutation();

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name ?? '' },
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
  });

  useEffect(() => {
    if (profile?.name) {
      profileForm.reset({ name: profile.name });
    }
  }, [profile?.name, profileForm]);

  if (isLoading) return <LoadingState label="Loading profile..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load profile'}
        onRetry={() => void refetch()}
      />
    );
  }

  const displayName = profile?.name ?? user?.name ?? '';
  const displayEmail = profile?.email ?? user?.email ?? '';

  const onProfileSubmit = async (values: ProfileValues) => {
    setNotice(null);
    setErrorMsg(null);
    try {
      await updateProfileMutation.mutateAsync(values.name);
      setNotice('Profile updated successfully.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiRequestError ? err.message : 'Failed to update profile',
      );
    }
  };

  const onPasswordSubmit = async (values: PasswordValues) => {
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await changePasswordMutation.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setNotice(res.message);
      passwordForm.reset();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiRequestError
          ? err.message
          : 'Failed to change password',
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Manage your account details, password, and active session. Avatars use initials only."
        actions={
          <Button variant="outline" size="sm" onClick={() => void logout()}>
            Sign Out & Revoke Session
          </Button>
        }
      />

      {notice ? <StatusBanner tone="success" message={notice} /> : null}
      {errorMsg ? <StatusBanner tone="warning" message={errorMsg} /> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>
              Initials-based avatar only (image uploads are out of scope).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center gap-4">
              <InitialsAvatar name={displayName} size="lg" />
              <div>
                <p className="font-semibold text-slate-900">{displayName}</p>
                <p className="text-xs text-slate-500">{displayEmail}</p>
                <div className="mt-1">
                  <RoleBadge role={role} />
                </div>
              </div>
            </div>

            <form
              onSubmit={profileForm.handleSubmit(onProfileSubmit)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Display Name</Label>
                <Input id="profile-name" {...profileForm.register('name')} />
                {profileForm.formState.errors.name ? (
                  <p className="text-xs text-red-600">
                    {profileForm.formState.errors.name.message}
                  </p>
                ) : null}
              </div>
              <Button type="submit" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? 'Saving...' : 'Update Profile'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Verifies your current password and revokes older refresh sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  {...passwordForm.register('currentPassword')}
                />
                {passwordForm.formState.errors.currentPassword ? (
                  <p className="text-xs text-red-600">
                    {passwordForm.formState.errors.currentPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  {...passwordForm.register('newPassword')}
                />
                {passwordForm.formState.errors.newPassword ? (
                  <p className="text-xs text-red-600">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  {...passwordForm.register('confirmPassword')}
                />
                {passwordForm.formState.errors.confirmPassword ? (
                  <p className="text-xs text-red-600">
                    {passwordForm.formState.errors.confirmPassword.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" disabled={changePasswordMutation.isPending}>
                {changePasswordMutation.isPending
                  ? 'Updating...'
                  : 'Change Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
