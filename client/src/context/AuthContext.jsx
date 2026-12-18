import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  firebaseCreateAccount,
  firebaseDeleteCurrentUser,
  firebaseGetFreshIdToken,
  firebaseReloadUser,
  firebaseSendVerificationEmail,
  firebaseSignIn,
  firebaseSignOut,
  formatFirebaseAuthError,
  isFirebaseClientConfigured,
  subscribeFirebaseAuthState,
  subscribeFirebaseIdToken,
} from '../config/firebase.js';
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
  const [authMode, setAuthMode] = useState(null);
  const [pendingLinkRegistration, setPendingLinkRegistration] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const accessTokenRef = useRef(null);
  const authModeRef = useRef(null);
  const registerInFlightRef = useRef(false);
  const onSessionResetRef = useRef(onSessionReset);
  onSessionResetRef.current = onSessionReset;

  const applySession = useCallback((nextToken, nextUser, nextMode = null) => {
    accessTokenRef.current = nextToken || null;
    authModeRef.current = nextMode || (nextUser ? 'campusx_admin' : null);
    setAccessToken(nextToken || null);
    setUser(nextUser || null);
    setAuthMode(authModeRef.current);
  }, []);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    authModeRef.current = null;
    setAccessToken(null);
    setUser(null);
    setAuthMode(null);
    setPendingLinkRegistration(false);
    onSessionResetRef.current?.();
  }, []);

  const refreshAccessToken = useCallback(async () => {
    if (authModeRef.current === 'firebase_student' && isFirebaseClientConfigured()) {
      const freshToken = await firebaseGetFreshIdToken(null, true);
      if (!freshToken) {
        clearSession();
        return null;
      }
      accessTokenRef.current = freshToken;
      setAccessToken(freshToken);
      return freshToken;
    }

    const response = await authApi.refresh();
    const nextToken = response?.data?.accessToken || null;
    const nextUser = response?.data?.user || null;

    if (!nextToken || !nextUser) {
      clearSession();
      return null;
    }

    applySession(nextToken, nextUser, 'campusx_admin');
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

    async function restoreAdminOrLegacyCookieSession() {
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
          applySession(response.data.accessToken, response.data.user, 'campusx_admin');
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

    if (!isFirebaseClientConfigured()) {
      restoreAdminOrLegacyCookieSession();
      return () => {
        cancelled = true;
      };
    }

    let initializedOnce = false;
    const unsubAuth = subscribeFirebaseAuthState(async (fbUser) => {
      if (cancelled || registerInFlightRef.current) return;

      if (!fbUser) {
        if (authModeRef.current === 'firebase_student') {
          clearSession();
          if (!initializedOnce) {
            initializedOnce = true;
            setIsInitializing(false);
          }
          return;
        }
        await restoreAdminOrLegacyCookieSession();
        initializedOnce = true;
        return;
      }

      try {
        const idToken = await firebaseGetFreshIdToken(fbUser, false);
        const meRes = await authApi.getMe(idToken);
        if (!cancelled && meRes?.data?.user) {
          setPendingLinkRegistration(false);
          applySession(idToken, meRes.data.user, 'firebase_student');
        }
      } catch (err) {
        if (!cancelled) {
          if (err?.code === 'FIREBASE_ACCOUNT_NOT_LINKED') {
            setPendingLinkRegistration(true);
            accessTokenRef.current = null;
            setAccessToken(null);
            setUser(null);
          } else {
            await firebaseSignOut().catch(() => {});
            clearSession();
          }
        }
      } finally {
        if (!cancelled && !initializedOnce) {
          initializedOnce = true;
          setIsInitializing(false);
        }
      }
    });

    const unsubToken = subscribeFirebaseIdToken(async (fbUser) => {
      if (cancelled || !fbUser) return;
      if (authModeRef.current !== 'firebase_student') return;
      try {
        const freshToken = await firebaseGetFreshIdToken(fbUser, false);
        if (!cancelled && freshToken && freshToken !== accessTokenRef.current) {
          accessTokenRef.current = freshToken;
          setAccessToken(freshToken);
        }
      } catch {
        // Token refresh failures are handled by 401 retry or sign-out listener
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      unsubToken();
    };
  }, [applySession, clearSession, ensureReady, hasReadinessProvider]);

  const login = useCallback(
    async (credentials) => {
      if (isFirebaseClientConfigured()) {
        try {
          const cred = await firebaseSignIn({
            email: credentials.email.trim().toLowerCase(),
            password: credentials.password,
          });
          const idToken = await firebaseGetFreshIdToken(cred.user, true);

          try {
            const meRes = await authApi.getMe(idToken);
            const loggedUser = meRes?.data?.user || null;
            onSessionResetRef.current?.();
            setPendingLinkRegistration(false);
            applySession(idToken, loggedUser, 'firebase_student');
            return {
              success: true,
              data: { accessToken: idToken, user: loggedUser },
            };
          } catch (meErr) {
            if (meErr?.code === 'FIREBASE_ACCOUNT_NOT_LINKED') {
              const linkRes = await authApi.firebaseRegister({}, idToken);
              if (linkRes?.data?.user) {
                onSessionResetRef.current?.();
                setPendingLinkRegistration(false);
                applySession(idToken, linkRes.data.user, 'firebase_student');
                return {
                  success: true,
                  data: { accessToken: idToken, user: linkRes.data.user },
                };
              }
              if (linkRes?.data?.linkPendingVerification) {
                setPendingLinkRegistration(true);
                return {
                  success: true,
                  data: {
                    linkPendingVerification: true,
                    user: {
                      email: cred.user.email,
                      role: 'STUDENT',
                      isEmailVerified: false,
                    },
                  },
                };
              }
            }
            if (meErr?.code === 'ADMIN_FIREBASE_AUTH_FORBIDDEN') {
              await firebaseSignOut().catch(() => {});
            } else {
              throw meErr;
            }
          }
        } catch (fbErr) {
          const fbCode = fbErr?.code || '';
          if (fbCode === 'auth/too-many-requests') {
            throw new Error('Too many login attempts. Please wait a few minutes and try again.');
          }
          if (fbCode === 'auth/user-disabled') {
            throw new Error('Your account has been disabled or suspended. Contact an administrator.');
          }
          const isFallbackAuthCode = [
            'auth/invalid-credential',
            'auth/user-not-found',
            'auth/wrong-password',
            'auth/invalid-login-credentials',
          ].includes(fbCode);

          if (!isFallbackAuthCode && !fbCode.startsWith('FIREBASE_') && fbCode !== 'ADMIN_FIREBASE_AUTH_FORBIDDEN') {
            throw fbErr;
          }
          if (fbErr && !isFallbackAuthCode && fbCode !== 'ADMIN_FIREBASE_AUTH_FORBIDDEN') {
            throw fbErr;
          }
        }
      }

      const response = await authApi.login(credentials);
      if (response?.data?.mfaRequired) {
        return response;
      }
      const nextToken = response?.data?.accessToken || null;
      const nextUser = response?.data?.user || null;
      onSessionResetRef.current?.();
      applySession(nextToken, nextUser, 'campusx_admin');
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
      applySession(nextToken, nextUser, 'campusx_admin');
      return response;
    },
    [applySession]
  );

  const register = useCallback(
    async (payload) => {
      if (!isFirebaseClientConfigured()) {
        return authApi.register(payload);
      }

      registerInFlightRef.current = true;
      let cred;
      try {
        try {
          cred = await firebaseCreateAccount({
            email: payload.email.trim().toLowerCase(),
            password: payload.password,
          });
        } catch (fbErr) {
          throw formatFirebaseAuthError(fbErr, 'Unable to create student account.');
        }

        try {
          await firebaseSendVerificationEmail(cred.user);
          const idToken = await firebaseGetFreshIdToken(cred.user, true);
          const response = await authApi.firebaseRegister(
            {
              fullName: payload.fullName,
              coreNoticeAccepted: payload.coreNoticeAccepted,
              noticeVersion: payload.noticeVersion,
              declaredAdult: payload.declaredAdult,
              optionalConsents: payload.optionalConsents,
            },
            idToken
          );

          if (response?.data?.linkPendingVerification) {
            setPendingLinkRegistration(true);
          } else if (response?.data?.user) {
            setPendingLinkRegistration(false);
            applySession(idToken, response.data.user, 'firebase_student');
          }

          return {
            ...response,
            data: {
              ...(response?.data || {}),
              verificationEmailSent: true,
            },
          };
        } catch (err) {
          await firebaseDeleteCurrentUser(cred.user).catch(() => {});
          throw formatFirebaseAuthError(err, 'Unable to complete student registration.');
        }
      } finally {
        registerInFlightRef.current = false;
      }
    },
    [applySession]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!isFirebaseClientConfigured()) {
      throw formatFirebaseAuthError({ code: 'auth/firebase-not-configured' });
    }
    await firebaseSendVerificationEmail();
    return { sent: true };
  }, []);

  const refreshFirebaseVerification = useCallback(async () => {
    if (!isFirebaseClientConfigured()) {
      return { verified: Boolean(user?.isEmailVerified), user };
    }

    const reloaded = await firebaseReloadUser();
    if (!reloaded) {
      throw new Error('Sign in with your college email first to refresh verification status.');
    }

    const freshToken = await firebaseGetFreshIdToken(reloaded, true);
    if (!freshToken) {
      throw new Error('Unable to obtain a fresh Firebase authentication token.');
    }

    if (pendingLinkRegistration || !user) {
      const regRes = await authApi.firebaseRegister({}, freshToken);
      const linkedUser = regRes?.data?.user || null;
      if (linkedUser) {
        setPendingLinkRegistration(false);
        applySession(freshToken, linkedUser, 'firebase_student');
      }
      return {
        verified: Boolean(linkedUser?.isEmailVerified),
        linkPendingVerification: Boolean(regRes?.data?.linkPendingVerification),
        user: linkedUser,
      };
    }

    const meRes = await authApi.getMe(freshToken);
    const nextUser = meRes?.data?.user || null;
    if (nextUser) {
      applySession(freshToken, nextUser, 'firebase_student');
    }
    return {
      verified: Boolean(nextUser?.isEmailVerified),
      user: nextUser,
    };
  }, [applySession, pendingLinkRegistration, user]);

  const verifyEmail = useCallback(async (payload) => {
    const response = await authApi.verifyEmail(payload);
    if (response?.data?.user) {
      setUser((prev) => (prev && prev.id === response.data.user.id ? response.data.user : prev));
    }
    return response;
  }, []);

  const refreshUser = useCallback(async () => {
    if (authModeRef.current === 'firebase_student' && isFirebaseClientConfigured()) {
      const freshToken = await firebaseGetFreshIdToken(null, true);
      if (freshToken) {
        accessTokenRef.current = freshToken;
        setAccessToken(freshToken);
      }
    }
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
      await firebaseSignOut().catch(() => {});
      await authApi.logout().catch(() => {});
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      authMode,
      pendingLinkRegistration,
      isAuthenticated: Boolean(user && accessToken),
      isInitializing,
      verificationStatus: user?.verificationStatus || null,
      login,
      verifyMfaLogin,
      register,
      verifyEmail,
      resendVerificationEmail,
      refreshFirebaseVerification,
      logout,
      refreshUser,
      refreshAccessToken,
      updateUserState,
      clearSession,
    }),
    [
      user,
      accessToken,
      authMode,
      pendingLinkRegistration,
      isInitializing,
      login,
      verifyMfaLogin,
      register,
      verifyEmail,
      resendVerificationEmail,
      refreshFirebaseVerification,
      logout,
      refreshUser,
      refreshAccessToken,
      updateUserState,
      clearSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
