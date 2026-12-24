'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ProjectRoleBadge } from '@/components/domain/status-badges';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/providers/app-providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/form-controls';
import { EmptyState, ErrorState, LoadingState, StatusBanner } from '@/components/ui/state-views';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiRequestError } from '@/lib/api-client';
import {
  useCreateProjectMutation,
  useProjectsQuery,
  useTemplatesQuery,
} from '@/lib/queries/workboard';

const createProjectSchema = z.object({
  name: z.string().min(2, 'Project name must be at least 2 characters'),
  key: z
    .string()
    .min(2, 'Key must be 2-16 characters')
    .max(16, 'Key must be 2-16 characters')
    .regex(/^[A-Za-z0-9]+$/, 'Use letters and numbers only'),
  description: z.string().optional(),
  templateId: z.string().optional(),
});

type CreateProjectValues = z.infer<typeof createProjectSchema>;

export default function ProjectsPage() {
  const { role } = useAuthSession();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const { data: projects, isLoading, isError, error, refetch } = useProjectsQuery({
    ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
  });
  const { data: templates } = useTemplatesQuery();
  const createMutation = useCreateProjectMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateProjectValues>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: { name: '', key: '', description: '', templateId: '' },
  });

  const filtered = useMemo(() => {
    if (!projects) return [];
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.key.toLowerCase().includes(q),
    );
  }, [projects, search]);

  const onCreateSubmit = async (values: CreateProjectValues) => {
    setMutationError(null);
    setSuccessMsg(null);
    try {
      const created = await createMutation.mutateAsync({
        name: values.name,
        key: values.key.toUpperCase(),
        ...(values.description ? { description: values.description } : {}),
        ...(values.templateId ? { templateId: values.templateId } : {}),
      });
      setSuccessMsg(`Created project ${created.key} — ${created.name}.`);
      reset();
      setDialogOpen(false);
    } catch (err) {
      setMutationError(
        err instanceof ApiRequestError
          ? err.message
          : 'Failed to create project',
      );
    }
  };

  if (isLoading) return <LoadingState label="Loading projects..." />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load projects'}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description="Browse engineering projects scoped to your workspace role and project memberships."
        actions={
          role === 'ADMIN' ? (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              New Project
            </Button>
          ) : null
        }
      />

      {successMsg ? <StatusBanner tone="success" message={successMsg} /> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or key..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'ARCHIVED')
            }
            className="w-36"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1">
          <Button
            variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('cards')}
          >
            <LayoutGrid className="h-4 w-4" />
            Cards
          </Button>
          <Button
            variant={viewMode === 'table' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('table')}
          >
            <List className="h-4 w-4" />
            Table
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching projects"
          description="Try adjusting your search query or create a new project."
        />
      ) : viewMode === 'cards' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <Card key={project.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {project.key}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {project.status === 'ARCHIVED' ? (
                      <Badge variant="neutral">Archived</Badge>
                    ) : null}
                    {project.isDemo ? <Badge variant="amber">Demo</Badge> : null}
                    {project.callerProjectRole ? (
                      <ProjectRoleBadge role={project.callerProjectRole} />
                    ) : null}
                  </div>
                </div>
                <CardTitle className="pt-1">
                  <Link
                    href={`/app/projects/${project.id}`}
                    className="hover:underline"
                  >
                    {project.name}
                  </Link>
                </CardTitle>
                <CardDescription className="line-clamp-2">
                  {project.description ?? 'No description'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>PM: {project.managerName ?? 'Unassigned'}</span>
                  <span>{project.memberCount} members</span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Link href={`/app/projects/${project.id}`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      Overview
                    </Button>
                  </Link>
                  <Link href={`/app/projects/${project.id}/board`} className="flex-1">
                    <Button size="sm" className="w-full">
                      Kanban Board
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Key</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Tasks</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((project) => (
                <TableRow key={project.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    {project.key}
                  </TableCell>
                  <TableCell className="font-medium text-slate-900">
                    <Link
                      href={`/app/projects/${project.id}`}
                      className="hover:underline"
                    >
                      {project.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">
                    {project.managerName ?? 'Unassigned'}
                  </TableCell>
                  <TableCell className="text-xs">{project.memberCount}</TableCell>
                  <TableCell className="text-xs">
                    {project.taskCounts.done}/{project.taskCounts.total} done
                  </TableCell>
                  <TableCell>
                    <Link href={`/app/projects/${project.id}/board`}>
                      <Button variant="outline" size="sm">
                        Open Board
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Create Project"
        description="Project keys must be unique within the workspace."
      >
        <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
          {mutationError ? (
            <StatusBanner tone="warning" message={mutationError} />
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="proj-name">Project Name</Label>
            <Input
              id="proj-name"
              placeholder="Payments Gateway"
              {...register('name')}
            />
            {errors.name ? (
              <p className="text-xs text-red-600">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="proj-key">Project Key</Label>
            <Input
              id="proj-key"
              placeholder="PAY"
              className="font-mono uppercase"
              {...register('key')}
            />
            {errors.key ? (
              <p className="text-xs text-red-600">{errors.key.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="proj-template">Template (Optional)</Label>
            <Select id="proj-template" {...register('templateId')}>
              <option value="">Blank Project</option>
              {(templates ?? []).map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} · {tpl.category} ({tpl.taskCount} tasks)
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="proj-desc">Description</Label>
            <Textarea
              id="proj-desc"
              placeholder="Scope and engineering goals..."
              {...register('description')}
            />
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
              {createMutation.isPending ? 'Creating...' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
