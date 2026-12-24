'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ProjectRoleBadge } from '@/components/domain/status-badges';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Project } from '@/types/domain';

export function ProjectHeaderWithTabs({
  project,
  actions,
}: {
  project: Project;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const baseHref = `/app/projects/${project.id}`;
  const isBoard = pathname.startsWith(`${baseHref}/board`);

  const tabs = [
    { label: 'Overview', href: `${baseHref}?tab=overview`, active: !isBoard },
    { label: 'Board', href: `${baseHref}/board`, active: isBoard },
    { label: 'Members', href: `${baseHref}?tab=members`, active: false },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${project.key} — ${project.name}`}
        description={project.description ?? 'No project description provided.'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {project.isDemo ? <Badge variant="amber">Demo</Badge> : null}
            {project.callerProjectRole ? (
              <ProjectRoleBadge role={project.callerProjectRole} />
            ) : null}
            {actions}
          </div>
        }
      />

      <div className="flex gap-1 border-b border-slate-200">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            className={cn(
              'border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              tab.active
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
