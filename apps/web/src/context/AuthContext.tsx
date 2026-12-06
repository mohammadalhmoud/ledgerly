import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, api, setAuthToken } from '../lib/api';
import type { AuthResponse, UserProfile } from '../lib/types';

const TOKEN_KEY = 'ledgerly_token';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
  }) => Promise<UserProfile>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setAuthToken(null);
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    const profile = await api<UserProfile>('/auth/me');
    setUser(profile);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    setAuthToken(token);
    api<UserProfile>('/auth/me')
      .then(setUser)
      .catch((error: unknown) => {
        // A transient network failure should not sign the user out; only an
        // invalid or expired token should clear the stored session.
        if (error instanceof ApiError && error.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          setAuthToken(null);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('ledgerly:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ledgerly:unauthorized', onUnauthorized);
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api<AuthResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    localStorage.setItem(TOKEN_KEY, response.accessToken);
    setAuthToken(response.accessToken);
    setUser(response.user);
    return response.user;
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; organizationName: string }) => {
      const response = await api<AuthResponse>('/auth/register', {
        method: 'POST',
        body: input,
      });
      localStorage.setItem(TOKEN_KEY, response.accessToken);
      setAuthToken(response.accessToken);
      setUser(response.user);
      return response.user;
    },
    [],
  );

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refresh }),
    [user, loading, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export function defaultOrganizationId(user: UserProfile | null) {
  return user?.memberships[0]?.organization.id ?? null;
}
