import type { WorkspaceRole } from '@prisma/client';

export interface JwtAccessPayload {
  sub: string;
  workspaceId: string;
  role: WorkspaceRole;
}

export interface CurrentUserContext {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  role: WorkspaceRole;
}
