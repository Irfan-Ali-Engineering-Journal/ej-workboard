import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

const replaceMock = vi.fn();
const setAuthSessionMock = vi.fn();
const loginMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

vi.mock('@/components/providers/app-providers', () => ({
  useAuthSession: () => ({ setAuthSession: setAuthSessionMock }),
}));

vi.mock('@/lib/api/repositories', () => ({
  authApi: {
    login: (...args: unknown[]) => loginMock(...args),
  },
}));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Zod validation errors when submitted empty', async () => {
    render(React.createElement(LoginPage));

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(
      await screen.findByText('Enter a valid email address'),
    ).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('submits credentials, sets session, and redirects to dashboard', async () => {
    loginMock.mockResolvedValue({
      accessToken: 'acc',
      refreshToken: 'ref',
      user: { id: 'u-1', email: 'a@ej.local', name: 'Aisha', role: 'ADMIN' },
      workspace: { id: 'ws-1', name: 'Northstar', slug: 'northstar' },
    });

    render(React.createElement(LoginPage));

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'a@ej.local' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'StrongPassword123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'a@ej.local',
        password: 'StrongPassword123!',
      });
    });
    expect(setAuthSessionMock).toHaveBeenCalled();
    expect(replaceMock).toHaveBeenCalledWith('/app/dashboard');
  });
});
