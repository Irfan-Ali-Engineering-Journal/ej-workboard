import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-2 flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
              EJ
            </span>
            <span className="text-sm font-semibold text-slate-700">
              Engineering Journal Workboard
            </span>
          </div>
          <CardTitle className="text-xl">
            Workspace-based Project & Task Management
          </CardTitle>
          <CardDescription>
            Frontend foundation with role-aware UI states, TanStack Query, React
            Hook Form, Zod, and same-origin <code>/api</code> integration.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link href="/app/dashboard">
            <Button>Open Workspace Preview</Button>
          </Link>
          <Link href="/login">
            <Button variant="outline">Sign In</Button>
          </Link>
          <Link href="/register">
            <Button variant="outline">Create Workspace</Button>
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
