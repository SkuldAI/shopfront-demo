/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  AUTH/LOGIN.TS                                               — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  LOGIN: this flow handles login. A shop customer sends email + password  ║
 * ║  and gets a session token back.                                          ║
 * ║                                                                          ║
 * ║  POST /api/auth/login           (no auth; body: { email, password })     ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • handleJson             parse the request body onto data.body        ║
 * ║    • parseCredentials       body → data.input via the `input` schema     ║
 * ║    • findCustomerByEmail    email → unsafe.state.customer (or null)      ║
 * ║    • verifyPassword         scrypt check; 401 when it does not match     ║
 * ║    • issueSession           random token, store its sha256 + expiry      ║
 * ║    • formatSession          token, expiry, customer, shaped by `output`  ║
 * ║                                                                          ║
 * ║  STATE (unsafe.state):                                                   ║
 * ║    • customer     written by findCustomerByEmail                         ║
 * ║                                                                          ║
 * ║  An unknown email and a wrong password get the same 401, with the same   ║
 * ║  message, after the same scrypt work: login never reveals whether an     ║
 * ║  email has an account. Signup is auth/signup.                            ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { handleJson } from '@skuldai/http-trigger/dist';
import { issueSession } from '@actions/auth/issueSession';
import { HttpError } from '@lib/httpError';
import { INVALID_CREDENTIALS, MAX_EMAIL_LENGTH, MAX_PASSWORD_LENGTH, normalizeEmail } from '@lib/customerAuth';
import { toCustomerResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse, SessionResponse } from '@type/customer';

export const triggers = [{ type: 'http', method: 'POST', path: 'auth/login' }];

export const input = z.object({
    email: z.string().trim().min(1, 'is required').max(MAX_EMAIL_LENGTH),
    password: z.string().min(1, 'is required').max(MAX_PASSWORD_LENGTH),
});

// The session shape is repeated in auth/signup on purpose: flows never import each other.
export const output = z.object({
    token: z.string(),
    expiresAt: z.string(),
    customer: z.object({ _id: z.string(), email: z.string(), name: z.string().nullable() }),
});

export default [
    handleJson,
    parseCredentials,
    findCustomerByEmail,
    verifyPassword,
    issueSession,
    formatSession,
];

type Credentials = z.infer<typeof input>;

function parseCredentials(data: { body?: unknown }) {
    const credentials = parseInput(input, data.body);
    return { ...data, input: { ...credentials, email: normalizeEmail(credentials.email) } };
}

/** The document stays on `unsafe.state`: it carries the password hash, which must not ride on `data`. */
async function findCustomerByEmail(data: { input: Credentials }, unsafe: Pick<Unsafe, 'models' | 'state'>) {
    unsafe.state.customer = await unsafe.models.Customer.findOne({ email: data.input.email });
    return data;
}

/** Runs the hash check even when no customer was found, then drops the password from `data`. */
async function verifyPassword(data: { input: Credentials }, unsafe: Pick<Unsafe, 'passwords' | 'state'>) {
    const customer = unsafe.state.customer ?? null;
    const matches = await unsafe.passwords.verify(data.input.password, customer?.passwordHash ?? null);

    if (!customer || !matches) {
        throw new HttpError(401, INVALID_CREDENTIALS);
    }

    return { ...data, input: { email: data.input.email }, customer: toCustomerResponse(customer) };
}

function formatSession(data: { session: SessionResponse; customer: CustomerResponse }) {
    return {
        response: { result: shapeOutput(output, { ...data.session, customer: data.customer }), success: true },
    };
}
