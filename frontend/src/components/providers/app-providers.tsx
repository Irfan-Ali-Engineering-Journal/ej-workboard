'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  clearSessionTokens,
  getSessionTokens,
  registerUnauthorizedHandler,
  setSessionTokens,
} from '@/lib/api-client';
import { authApi, type AuthSessionResponse } from '@/lib/api/repositories';
import type { Workspace, WorkspaceRole } from '@/types/domain';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: WorkspaceRole;
}

interface AuthSessionContextValue {
  user: AuthUser | null;
  workspace: Workspace | null;
  role: WorkspaceRole;
  isAuthenticated: boolean;
  setAuthSession: (session: AuthSessionResponse) => void;
  updateUserName: (name: string) => void;
  updateWorkspaceName: (name: string) => void;
  logout: () => Promise<void>;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: false,
          },
        },
      }),
  );

  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);

  const clearLocalSession = useCallback(() => {
    clearSessionTokens();
    setUser(null);
    setWorkspace(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearLocalSession();
      router.replace('/login');
    });
    return () => registerUnauthorizedHandler(null);
  }, [clearLocalSession, router]);

  const setAuthSession = useCallback(
    (session: AuthSessionResponse) => {
      setSessionTokens({
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      });
      setUser(session.user);
      setWorkspace(session.workspace);
      queryClient.clear();
    },
    [queryClient],
  );

  const updateUserName = useCallback((name: string) => {
    setUser((prev) => (prev ? { ...prev, name } : prev));
  }, []);

  const updateWorkspaceName = useCallback((name: string) => {
    setWorkspace((prev) => (prev ? { ...prev, name } : prev));
  }, []);

  const logout = useCallback(async () => {
    const tokens = getSessionTokens();
    try {
      if (tokens?.refreshToken) {
        await authApi.logout(tokens.refreshToken);
      }
    } catch {
      // Clear local session regardless of server logout response
    } finally {
      clearLocalSession();
      router.replace('/login');
    }
  }, [clearLocalSession, router]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionContext.Provider
        value={{
          user,
          workspace,
          role: user?.role ?? 'MEMBER',
          isAuthenticated: user !== null,
          setAuthSession,
          updateUserName,
          updateWorkspaceName,
          logout,
        }}
      >
        {children}
      </AuthSessionContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuthSession() {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used inside AppProviders');
  }
  return ctx;
}
