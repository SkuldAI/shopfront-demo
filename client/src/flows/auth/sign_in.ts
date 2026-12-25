/**
 * Signs the customer in with email and password and opens the catalogue.
 *
 * ACTIONS:
 *   • signInOnServer      server flow `auth/login` (timeout 8 s; on any error but an abort:
 *                         explainAuthFailure, which ends the flow)
 *   • startSession        keeps the session token, marks the customer as signed in
 *   • openCatalogue       on to the catalogue
 *
 * @remarks Emitted by `SignInForm`. Concurrency `drop`: a double submit signs in once.
 *
 * @story Sign in #1
 * @actor Customer
 * @screen Sign In (/login)
 * @screen Catalogue (/)
 *
 * @tag feature:auth
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainAuthFailure } from '@/actions/auth/explainAuthFailure';
import { signInOnServer } from '@/actions/auth/signInOnServer';
import { startSession } from '@/actions/auth/startSession';
import { openCatalogue } from '@/actions/catalogue/openCatalogue';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'auth.sign-in', concurrency: 'drop' }];

export const input = z.object({
  email: z.string().trim().min(1).max(254).describe('Email of the customer account.'),
  password: z.string().min(1).max(128).describe('Password as typed; sent once, never stored.'),
});

export default [
  withFallback(withTimeout(signInOnServer as Action, { ms: 8000 }), explainAuthFailure as Action, { fallbackOn: isNotAbort }),
  startSession,
  openCatalogue,
];
