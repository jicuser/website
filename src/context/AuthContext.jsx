import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { supabase, getGoogleSignInAvailability } from '@/config/supabase';
import { startGoogleSignIn } from '@/lib/googleSignIn';
import { portalLoginHref } from '@/lib/portalDestination';
import { accountReturnOrigin } from '@/features/account/config';
import { createAuthRecovery, INITIAL_AUTH_STATE } from '@/lib/authRecovery';
import { hasPermission, hasAdminAccess } from '../../supabase/functions/_shared/access.js';
import useMyAccountAccess from '@/features/access/useMyAccountAccess';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState(INITIAL_AUTH_STATE);
  const recovery = useRef(null);
  useEffect(() => {
    const controller = createAuthRecovery(supabase, setState);
    recovery.current = controller;
    controller.start();
    return () => controller.dispose();
  }, []);

  const signIn = useCallback(async (email, password) => {
    const data = await recovery.current.signIn(email, password);
    if (!hasAdminAccess(data.profile)) {
      await recovery.current.signOut();
      throw new Error('This account does not have JIC administration access.');
    }
    return data;
  }, []);
  const signInMember = useCallback(
    (email, password) => recovery.current.signIn(email, password),
    [],
  );
  const signInWithGoogle = useCallback(
    (returnTo = '') =>
      startGoogleSignIn(
        supabase,
        getGoogleSignInAvailability,
        `${accountReturnOrigin(window.location.origin)}${portalLoginHref(returnTo)}`,
      ),
    [],
  );
  const signOut = useCallback(() => recovery.current.signOut(), []);
  const refreshProfile = useCallback(() => recovery.current.retry(), []);
  const { user, profile } = state;
  const accountAccess = useMyAccountAccess(user, profile);
  const isAdmin = Boolean(user && hasAdminAccess(profile));
  const isOwner = Boolean(isAdmin && profile?.is_owner);
  const can = useCallback(
    (permission) => Boolean(user && hasPermission(profile, permission)),
    [user, profile],
  );
  const value = useMemo(
    () => ({
      ...state,
      accountAccess,
      isAdmin,
      isOwner,
      can,
      signIn,
      signInMember,
      signInWithGoogle,
      signOut,
      refreshProfile,
    }),
    [
      state,
      accountAccess,
      isAdmin,
      isOwner,
      can,
      signIn,
      signInMember,
      signInWithGoogle,
      signOut,
      refreshProfile,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
