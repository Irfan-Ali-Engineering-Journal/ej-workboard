import { TaskPriority, TaskStatus, TaskType } from '@prisma/client';

export interface TemplateTaskDefinition {
  title: string;
  description: string;
  type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  position: number;
}

export interface BuiltinTemplateDefinition {
  slug: string;
  name: string;
  category: string;
  description: string;
  defaultKeyPrefix: string;
  tasks: TemplateTaskDefinition[];
}

export const BUILTIN_TEMPLATES: BuiltinTemplateDefinition[] = [
  {
    slug: 'software-product-development',
    name: 'Software Product Development',
    category: 'Product Engineering',
    description:
      'End-to-end product delivery workflow covering architecture, core APIs, UI integration, and release QA.',
    defaultKeyPrefix: 'SPD',
    tasks: [
      {
        title: 'Define system architecture and API contracts',
        description: 'Document domain models, endpoints, and authorization boundaries.',
        type: TaskType.TASK,
        priority: TaskPriority.HIGH,
        status: TaskStatus.TODO,
        position: 100,
      },
      {
        title: 'Implement core domain service and database migrations',
        description: 'Create versioned migrations, indexes, and transactional handlers.',
        type: TaskType.FEATURE,
        priority: TaskPriority.HIGH,
        status: TaskStatus.BACKLOG,
        position: 100,
      },
      {
        title: 'Build frontend views and form validation',
        description: 'Connect UI screens to API client with loading and error states.',
        type: TaskType.FEATURE,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.BACKLOG,
        position: 200,
      },
      {
        title: 'Write integration tests and security review checklist',
        description: 'Verify RBAC negative cases, validation errors, and build health.',
        type: TaskType.TASK,
        priority: TaskPriority.HIGH,
        status: TaskStatus.BACKLOG,
        position: 300,
      },
    ],
  },
  {
    slug: 'bug-fixing-and-maintenance',
    name: 'Bug Fixing and Maintenance',
    category: 'Reliability & Ops',
    description:
      'Structured triage, root-cause reproduction, regression testing, and patch verification.',
    defaultKeyPrefix: 'BUG',
    tasks: [
      {
        title: 'Triage incoming defect reports and assign severity',
        description: 'Review logs, reproduction steps, and affected user scope.',
        type: TaskType.TASK,
        priority: TaskPriority.HIGH,
        status: TaskStatus.TODO,
        position: 100,
      },
      {
        title: 'Reproduce critical production regression',
        description: 'Capture failing test case before implementing fix.',
        type: TaskType.BUG,
        priority: TaskPriority.CRITICAL,
        status: TaskStatus.BACKLOG,
        position: 100,
      },
      {
        title: 'Audit slow database queries and missing indexes',
        description: 'Inspect query plans and add indexes for frequent filters.',
        type: TaskType.TASK,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.BACKLOG,
        position: 200,
      },
      {
        title: 'Verify regression suite and update release notes',
        description: 'Confirm all automated checks pass before closing.',
        type: TaskType.TASK,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.BACKLOG,
        position: 300,
      },
    ],
  },
  {
    slug: 'website-launch',
    name: 'Website Launch',
    category: 'Web & Marketing',
    description:
      'Pre-launch checklist for responsive layout, accessibility, SEO metadata, and production smoke checks.',
    defaultKeyPrefix: 'WEB',
    tasks: [
      {
        title: 'Finalize landing page layout and responsive breakpoints',
        description: 'Verify mobile, tablet, and desktop viewport rendering.',
        type: TaskType.FEATURE,
        priority: TaskPriority.HIGH,
        status: TaskStatus.TODO,
        position: 100,
      },
      {
        title: 'Configure SEO metadata, Open Graph tags, and sitemap',
        description: 'Ensure canonical URLs and page titles are accurate.',
        type: TaskType.TASK,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.BACKLOG,
        position: 100,
      },
      {
        title: 'Run accessibility contrast and keyboard navigation audit',
        description: 'Verify focus rings, ARIA labels, and contrast ratios.',
        type: TaskType.BUG,
        priority: TaskPriority.HIGH,
        status: TaskStatus.BACKLOG,
        position: 200,
      },
      {
        title: 'Execute launch-day smoke test checklist',
        description: 'Validate forms, redirects, and health endpoints.',
        type: TaskType.TASK,
        priority: TaskPriority.CRITICAL,
        status: TaskStatus.BACKLOG,
        position: 300,
      },
    ],
  },
  {
    slug: 'mobile-application-development',
    name: 'Mobile Application Development',
    category: 'Mobile Engineering',
    description:
      'Cross-platform mobile delivery workflow from navigation shell to offline caching and store readiness.',
    defaultKeyPrefix: 'MOB',
    tasks: [
      {
        title: 'Set up app navigation shell and authentication flow',
        description: 'Configure stack/tab navigation and secure token refresh.',
        type: TaskType.FEATURE,
        priority: TaskPriority.HIGH,
        status: TaskStatus.TODO,
        position: 100,
      },
      {
        title: 'Implement offline-resilient state caching',
        description: 'Handle network interruptions gracefully with retry feedback.',
        type: TaskType.FEATURE,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.BACKLOG,
        position: 100,
      },
      {
        title: 'Fix layout overflow on small-screen viewports',
        description: 'Ensure lists and forms scroll cleanly with on-screen keyboard.',
        type: TaskType.BUG,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.BACKLOG,
        position: 200,
      },
      {
        title: 'Prepare release build and store submission checklist',
        description: 'Verify signing config, icons, and release notes.',
        type: TaskType.TASK,
        priority: TaskPriority.HIGH,
        status: TaskStatus.BACKLOG,
        position: 300,
      },
    ],
  },
];
