'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthShell } from '@/components/layout/auth-shell';
import { useAuthSession } from '@/components/providers/app-providers';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/form-controls';
import { StatusBanner } from '@/components/ui/state-views';
import { ApiRequestError } from '@/lib/api-client';
import { invitationsApi } from '@/lib/api/repositories';

const acceptInviteSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type AcceptInviteValues = z.infer<typeof acceptInviteSchema>;

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { setAuthSession } = useAuthSession();
  const token = params?.token ?? '';
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInviteValues>({
    resolver: zodResolver(acceptInviteSchema),
  });

  const onSubmit = async (values: AcceptInviteValues) => {
    setServerError(null);
    try {
      const session = await invitationsApi.accept({ ...values, token });
      setAuthSession(session);
      router.replace('/app/dashboard');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to accept invitation.');
      }
    }
  };

  return (
    <AuthShell
      title="Accept workspace invitation"
      description="Complete your profile to join the workspace with your assigned role."
      footer={
        <span>
          Already registered?{' '}
          <Link href="/login" className="font-medium text-slate-900 underline">
            Sign in
          </Link>
        </span>
      }
    >
      <StatusBanner
        tone="info"
        message={`Single-use invitation token detected (${token.slice(0, 12)}${token.length > 12 ? '...' : ''}).`}
      />
      {serverError ? <StatusBanner tone="warning" message={serverError} /> : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">Full Name</Label>
          <Input id="name" placeholder="Elena Rostova" {...register('name')} />
          {errors.name ? (
            <p className="text-xs text-red-600">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Invited Email Address</Label>
          <Input
            id="email"
            type="email"
            placeholder="elena@company.com"
            {...register('email')}
          />
          {errors.email ? (
            <p className="text-xs text-red-600">{errors.email.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Create Password</Label>
          <Input
            id="password"
            type="password"
            placeholder="At least 8 characters"
            {...register('password')}
          />
          {errors.password ? (
            <p className="text-xs text-red-600">{errors.password.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Joining workspace...' : 'Accept & Join Workspace'}
        </Button>
      </form>
    </AuthShell>
  );
}
