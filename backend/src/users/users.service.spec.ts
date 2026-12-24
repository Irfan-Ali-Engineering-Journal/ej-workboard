import { WorkspaceRole } from '@prisma/client';
import type { CurrentUserContext } from '../auth/types/auth-context';
import type { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let prismaMock: {
    user: { findUnique: jest.Mock; update: jest.Mock };
  };

  const actor: CurrentUserContext = {
    userId: 'u-1',
    email: 'elena@ej.local',
    name: 'Elena Rostova',
    workspaceId: 'ws-1',
    workspaceName: 'Northstar',
    workspaceSlug: 'northstar',
    role: WorkspaceRole.MEMBER,
  };

  beforeEach(() => {
    prismaMock = {
      user: { findUnique: jest.fn(), update: jest.fn() },
    };
    service = new UsersService(prismaMock as unknown as PrismaService);
  });

  it('returns profile with computed initials', () => {
    const profile = service.getProfile(actor);
    expect(profile.initials).toBe('ER');
    expect(profile.email).toBe('elena@ej.local');
  });

  it('updates display name and recomputes initials', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'u-1' });
    prismaMock.user.update.mockResolvedValue({
      id: 'u-1',
      email: 'elena@ej.local',
      name: 'Elena Vance',
    });

    const updated = await service.updateProfile(actor, { name: '  Elena Vance  ' });
    expect(updated.name).toBe('Elena Vance');
    expect(updated.initials).toBe('EV');
  });
});
