/**
 * Creates a customer account, signs the new customer in and opens the catalogue.
 *
 * ACTIONS:
 *   • signUpOnServer      server flow `auth/signup` (timeout 8 s; on any error but an abort:
 *                         explainAuthFailure, which ends the flow)
 *   • startSession        keeps the session token, marks the customer as signed in
 *   • openCatalogue       on to the catalogue
 *
 * @remarks Emitted by `SignUpForm`. Concurrency `drop`: a double submit creates one account.
 *
 * @story Create an account #1
 * @actor Visitor
 * @screen Sign Up (/signup)
 * @screen Catalogue (/)
 *
 * @tag feature:auth
 */
import { z } from 'zod';
import { withFallback, withTimeout } from '@skuldai/flows-hoa';
import type { Action } from '@skuldai/flows/core';
import { explainAuthFailure } from '@/actions/auth/explainAuthFailure';
import { signUpOnServer } from '@/actions/auth/signUpOnServer';
import { startSession } from '@/actions/auth/startSession';
import { openCatalogue } from '@/actions/catalogue/openCatalogue';
import { isNotAbort } from '@/lib/flowErrors';

export const triggers = [{ type: 'dom', event: 'auth.sign-up', concurrency: 'drop' }];

export const input = z.object({
  email: z.string().trim().max(254).email().describe('Email the account is created for.'),
  password: z.string().min(8).max(128).describe('Password, 8 to 128 characters.'),
  name: z.string().trim().min(1).max(100).optional().describe('Display name; left out when empty.'),
});

export default [
  withFallback(withTimeout(signUpOnServer as Action, { ms: 8000 }), explainAuthFailure as Action, { fallbackOn: isNotAbort }),
  startSession,
  openCatalogue,
];
