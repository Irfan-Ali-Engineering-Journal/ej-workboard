'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthShell } from '@/components/layout/auth-shell';
import { useAuthSession } from '@/components/providers/app-providers';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/form-controls';
import { StatusBanner } from '@/components/ui/state-views';
import { ApiRequestError } from '@/lib/api-client';
import { authApi } from '@/lib/api/repositories';

const registerSchema = z.object({
  workspaceName: z.string().min(2, 'Workspace name must be at least 2 characters'),
  name: z.string().min(2, 'Your name is required'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type RegisterValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { setAuthSession } = useAuthSession();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      const session = await authApi.register(values);
      setAuthSession(session);
      router.replace('/app/dashboard');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to reach registration service.');
      }
    }
  };

  return (
    <AuthShell
      title="Create your workspace"
      description="Registration creates a new workspace and assigns you as its first Admin."
      footer={
        <span>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-slate-900 underline">
            Sign in
          </Link>
        </span>
      }
    >
      {serverError ? <StatusBanner tone="warning" message={serverError} /> : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="workspaceName">Workspace Name</Label>
          <Input
            id="workspaceName"
            placeholder="Northstar Engineering"
            {...register('workspaceName')}
          />
          {errors.workspaceName ? (
            <p className="text-xs text-red-600">{errors.workspaceName.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="name">Full Name</Label>
          <Input id="name" placeholder="Aisha Khan" {...register('name')} />
          {errors.name ? (
            <p className="text-xs text-red-600">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Work Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="aisha@company.com"
            {...register('email')}
          />
          {errors.email ? (
            <p className="text-xs text-red-600">{errors.email.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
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
          {isSubmitting ? 'Creating workspace...' : 'Create Workspace'}
        </Button>
      </form>
    </AuthShell>
  );
}
