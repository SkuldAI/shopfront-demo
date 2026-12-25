/**
 * Signs the customer out of this browser and purges what their session loaded.
 *
 * ACTIONS:
 *   • endSession          forgets the token, clears the query cache and the store
 *
 * @remarks Emitted by `AppHeader`, on every screen. No server call. A screen that needs a
 * customer then sends the visitor to the sign-in screen by itself (`RequireAuth`).
 *
 * @story Sign in #2
 * @actor Customer
 * @screen Catalogue (/)
 *
 * @tag feature:auth
 */
import { z } from 'zod';
import { endSession } from '@/actions/auth/endSession';

export const triggers = [{ type: 'dom', event: 'auth.sign-out', concurrency: 'drop' }];

export const input = z.object({});

export default [
  endSession,
];
