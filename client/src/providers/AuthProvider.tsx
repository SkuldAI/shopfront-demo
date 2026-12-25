import { useEffect, useMemo, type ReactNode } from 'react';
import { AuthContext, type AuthContextValue } from '@/contexts/authContext';
import { queryClient } from '@/infra/queryClient';
import { onSessionRejected, readSession } from '@/infra/session';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectAuthStatus, selectCustomer, setAnonymous, setAuthenticated } from '@/store/slices/accountSlice';
import { resetApp } from '@/store/slices/resetApp';

/**
 * Exposes the shop session to the tree.
 *
 * The session itself (token, expiry, customer) lives in `infra/session.ts`; who is signed in is
 * the `account` slice. This provider connects the two:
 *   • at boot it restores a stored session into the slice
 *   • signing in, signing up and signing out are UI flows (`flows/auth/*`): they write the
 *     session through the `session` port and the slice through the `store` port
 *   • when the server answers 401 to the stored token, the session is over: every trace of it
 *     is purged, exactly as a sign-out does
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const status = useAppSelector(selectAuthStatus);
  const customer = useAppSelector(selectCustomer);

  useEffect(() => {
    const session = readSession();
    dispatch(session ? setAuthenticated(session.customer) : setAnonymous());

    return onSessionRejected(() => {
      queryClient.clear();
      dispatch(resetApp());
      dispatch(setAnonymous());
    });
  }, [dispatch]);

  const value = useMemo<AuthContextValue>(() => ({ status, customer }), [status, customer]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
