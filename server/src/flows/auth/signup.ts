/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  AUTH/SIGNUP.TS                                              — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  POST /api/auth/signup     (no auth; body: { email, password, name? })   ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • handleJson             parse the request body onto data.body        ║
 * ║    • validateSignup         body → data.input via the `input` schema     ║
 * ║    • createCustomer         scrypt the password, insert; 409 when taken  ║
 * ║    • issueSession           random token, store its sha256 + expiry      ║
 * ║    • formatSession          201, token + customer shaped by `output`     ║
 * ║                                                                          ║
 * ║  One account per email: the unique index on customers.email decides, so  ║
 * ║  two concurrent signups for one address cannot both succeed.             ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { handleJson } from '@skuldai/http-trigger/dist';
import { issueSession } from '@actions/auth/issueSession';
import { HttpError } from '@lib/httpError';
import { MAX_EMAIL_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, normalizeEmail } from '@lib/customerAuth';
import { toCustomerResponse } from '@lib/shopResponse';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse, SessionResponse } from '@type/customer';

export const triggers = [{ type: 'http', method: 'POST', path: 'auth/signup' }];

export const input = z.object({
    email: z.string().trim().max(MAX_EMAIL_LENGTH).email('must be a valid email'),
    password: z.string()
        .min(MIN_PASSWORD_LENGTH, `must be at least ${MIN_PASSWORD_LENGTH} characters`)
        .max(MAX_PASSWORD_LENGTH, `must be at most ${MAX_PASSWORD_LENGTH} characters`),
    name: z.string().trim().min(1).max(100).optional(),
});

// The session shape is repeated in auth/login on purpose: flows never import each other.
export const output = z.object({
    token: z.string(),
    expiresAt: z.string(),
    customer: z.object({ _id: z.string(), email: z.string(), name: z.string().nullable() }),
});

export default [
    handleJson,
    validateSignup,
    createCustomer,
    issueSession,
    formatSession,
];

type SignupInput = z.infer<typeof input>;

const DUPLICATE_KEY = 11000;

function validateSignup(data: { body?: unknown }) {
    const signup = parseInput(input, data.body);
    return { ...data, input: { ...signup, email: normalizeEmail(signup.email) } };
}

/** The password leaves `data` here: only its hash is kept. */
async function createCustomer(data: { input: SignupInput }, unsafe: Pick<Unsafe, 'models' | 'passwords'>) {
    const { password, ...profile } = data.input;
    const passwordHash = await unsafe.passwords.hash(password);

    try {
        const customer = await unsafe.models.Customer.create({ email: profile.email, name: profile.name ?? null, passwordHash });
        return { ...data, input: profile, customer: toCustomerResponse(customer) };
    } catch (error) {
        if ((error as { code?: number }).code === DUPLICATE_KEY) {
            throw new HttpError(409, 'an account with this email already exists');
        }
        throw error;
    }
}

function formatSession(data: { session: SessionResponse; customer: CustomerResponse }) {
    return {
        status: 201,
        response: { result: shapeOutput(output, { ...data.session, customer: data.customer }), success: true },
    };
}
