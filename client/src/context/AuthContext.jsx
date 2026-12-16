import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authApi } from '../features/auth/authApi.js';
import { useBackendReadiness } from '../hooks/useBackendReadiness.js';
import { configureApiAuth } from '../services/api.js';
import { AuthContext } from './authContextValue.js';

let inFlightStartupRefreshPromise = null;

function runSingleFlightRefresh() {
  if (!inFlightStartupRefreshPromise) {
    inFlightStartupRefreshPromise = authApi.refresh().finally(() => {
      inFlightStartupRefreshPromise = null;
    });
  }
  return inFlightStartupRefreshPromise;
}

export function AuthProvider({ children, onSessionReset }) {
  const { ensureReady, hasProvider: hasReadinessProvider } = useBackendReadiness();
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const accessTokenRef = useRef(null);
  const onSessionResetRef = useRef(onSessionReset);
  onSessionResetRef.current = onSessionReset;

  const applySession = useCallback((nextToken, nextUser) => {
    accessTokenRef.current = nextToken || null;
    setAccessToken(nextToken || null);
    setUser(nextUser || null);
  }, []);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    setAccessToken(null);
    setUser(null);
    onSessionResetRef.current?.();
  }, []);

  const refreshAccessToken = useCallback(async () => {
    const response = await authApi.refresh();
    const nextToken = response?.data?.accessToken || null;
    const nextUser = response?.data?.user || null;

    if (!nextToken || !nextUser) {
      clearSession();
      return null;
    }

    applySession(nextToken, nextUser);
    return nextToken;
  }, [applySession, clearSession]);

  useEffect(() => {
    configureApiAuth({
      getAccessToken: () => accessTokenRef.current,
      refreshAccessToken,
      onAuthFailure: clearSession,
    });
  }, [refreshAccessToken, clearSession]);

  useEffect(() => {
    let cancelled = false;

    async function initializeAuth() {
      try {
        if (hasReadinessProvider) {
          const readinessResult = await ensureReady();
          if (!readinessResult?.ready) {
            if (!cancelled) {
              clearSession();
            }
            return;
          }
        }
        const response = await runSingleFlightRefresh();
        if (!cancelled && response?.data?.accessToken && response?.data?.user) {
          applySession(response.data.accessToken, response.data.user);
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setIsInitializing(false);
        }
      }
    }

    initializeAuth();
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession, ensureReady, hasReadinessProvider]);

  const login = useCallback(
    async (credentials) => {
      const response = await authApi.login(credentials);
      if (response?.data?.mfaRequired) {
        return response;
      }
      const nextToken = response?.data?.accessToken || null;
      const nextUser = response?.data?.user || null;
      onSessionResetRef.current?.();
      applySession(nextToken, nextUser);
      return response;
    },
    [applySession]
  );

  const verifyMfaLogin = useCallback(
    async (payload) => {
      const response = await authApi.verifyMfaLogin(payload);
      const nextToken = response?.data?.accessToken || null;
      const nextUser = response?.data?.user || null;
      onSessionResetRef.current?.();
      applySession(nextToken, nextUser);
      return response;
    },
    [applySession]
  );

  const register = useCallback(async (payload) => {
    return authApi.register(payload);
  }, []);

  const verifyEmail = useCallback(async (payload) => {
    const response = await authApi.verifyEmail(payload);
    if (response?.data?.user) {
      setUser((prev) => (prev && prev.id === response.data.user.id ? response.data.user : prev));
    }
    return response;
  }, []);

  const refreshUser = useCallback(async () => {
    const response = await authApi.getMe();
    if (response?.data?.user) {
      setUser(response.data.user);
      return response.data.user;
    }
    return null;
  }, []);

  const updateUserState = useCallback((nextUser) => {
    setUser(nextUser || null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isInitializing,
      verificationStatus: user?.verificationStatus || null,
      login,
      verifyMfaLogin,
      register,
      verifyEmail,
      logout,
      refreshUser,
      refreshAccessToken,
      updateUserState,
      clearSession,
    }),
    [
      user,
      accessToken,
      isInitializing,
      login,
      verifyMfaLogin,
      register,
      verifyEmail,
      logout,
      refreshUser,
      refreshAccessToken,
      updateUserState,
      clearSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
