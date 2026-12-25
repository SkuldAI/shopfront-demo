/** Small fakes for the ports. Each test passes only the `Pick<Unsafe, ...>` its action declares. */
import { Readable } from 'node:stream';
import { createMemoryIdempotencyStore } from '@skuldai/flows-hoa';
import { hmacSha256, safeEqual, sha256 } from '@infra/hashing';
import type { Ports, Unsafe } from '@infra/unsafe';
import type { IAccount } from '@type/account';

export const NOW = new Date('2024-01-02T03:04:05.000Z');

export const fakeLog = () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() });

export const fakeClock = (date: Date = NOW) => ({
    now: jest.fn(() => date.getTime()),
    date: jest.fn(() => date),
    uptimeSeconds: jest.fn(() => 42),
    sleep: jest.fn(async () => undefined),
});

/** An ObjectId stand-in: the code under test only calls `toString()`. */
export const oid = (hex: string) => ({ toString: () => hex });

export const fakeAccountDoc = (overrides: Record<string, unknown> = {}) => ({
    _id: oid('a'.repeat(24)),
    email: 'ada@example.com',
    name: 'Ada',
    photoURL: null,
    role: 'user',
    settings: { locale: 'en' },
    createdAt: NOW,
    ...overrides,
}) as unknown as IAccount;

export const asModels = (models: object) => models as unknown as Unsafe['models'];

// ---------------------------------------------------------------- whole flows

export const ACCOUNT_ID = 'a'.repeat(24);
export const firebaseUser = { uid: 'u1', email: 'a@b.c', name: null, picture: null, emailVerified: true, signInProvider: null };

/** Wraps every method in a jest.fn that calls through. Ports get frozen, so `jest.spyOn` cannot be used on them later. */
export function spied<T extends object>(target: T): { [K in keyof T]: T[K] extends (...args: infer A) => infer R ? jest.Mock<R, A> : T[K] } {
    return Object.fromEntries(Object.entries(target).map(([key, value]) => [key, typeof value === 'function' ? jest.fn(value as any) : value])) as any;
}

/** Test-only webhook secret; the real one comes from PAYMENTS_WEBHOOK_SECRET. */
export const WEBHOOK_SECRET = 'test-webhook-secret';

/** Stand-in for scrypt: fast and deterministic. The real one is tested in tests/infra/passwords.test.ts. */
export const fakePasswords = () => ({
    hash: jest.fn(async (password: string) => `hashed:${password}`),
    verify: jest.fn(async (password: string, stored: string | null) => stored === `hashed:${password}`),
});

/** Every port, faked, for running a whole flow through `new Flows({ ports })`. */
export function fakePorts(overrides: Partial<Record<keyof Ports, unknown>> = {}) {
    const account = fakeAccountDoc({ _id: oid(ACCOUNT_ID) });
    let n = 0;
    return {
        log: fakeLog(),
        clock: fakeClock(),
        ids: { uuid: jest.fn(() => `id-${++n}`), token: jest.fn(() => `token-${++n}`) },
        config: { port: jest.fn(() => 3000), paymentsWebhookSecret: jest.fn(() => WEBHOOK_SECRET) },
        firebase: { verifyIdToken: jest.fn().mockResolvedValue(firebaseUser) },
        db: { readyState: jest.fn(() => 1) },
        passwords: fakePasswords(),
        hashing: { sha256, hmacSha256, safeEqual },
        payments: {
            createIntent: jest.fn(async ({ orderId }: { orderId: string }) => (
                { id: `pi_${orderId}`, clientSecret: `pi_${orderId}_secret_x`, status: 'requires_payment_method' }
            )),
        },
        models: { Account: { findOneAndUpdate: jest.fn().mockResolvedValue(account) } },
        idempotency: spied(createMemoryIdempotencyStore({ now: () => NOW.getTime() })),
        ...overrides,
    } as unknown as Omit<Ports, 'idempotency'> & { idempotency: ReturnType<typeof spied<Ports['idempotency']>> };
}

/** The `req` http-trigger puts on unsafe: `handleJson` reads the JSON body from it. */
export const fakeReq = (body?: unknown) => Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);

/** Lets pending promise callbacks (and the flows engine's awaits) run. */
export const flush = async (rounds = 20) => { for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r)); };
