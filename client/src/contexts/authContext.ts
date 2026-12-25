import { createContext } from 'react';
import type { Customer } from '@/types/shop';

export interface AuthContextValue {
  status: 'initializing' | 'authenticated' | 'anonymous';
  /** The signed-in shop customer; null while initializing or anonymous. */
  customer: Customer | null;
}

/**
 * The context object lives apart from its provider so that
 * `providers/AuthProvider.tsx` exports a component and nothing else — which is what keeps
 * React Fast Refresh working for it.
 */
export const AuthContext = createContext<AuthContextValue | null>(null);
