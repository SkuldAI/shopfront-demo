/**
 * The typed contract between actions and the outside world. TYPES ONLY, no runtime imports.
 *
 * - `Ports` are built once at boot (`infra/ports.ts`), handed to `new Flows({ ports })` and
 *   deep-frozen by the framework. Actions read them from their 2nd parameter, `unsafe`, and
 *   declare the smallest `Pick<Unsafe, ...>` they need.
 * - `state` is the only mutable part: a fresh object per execution, for values that cannot
 *   survive the JSON clone of `data` (Mongoose documents). Discouraged; every key a flow uses
 *   is declared in that flow's FLOW MAP `STATE:` block.
 * - `req` / `res` are added per request by http-trigger.
 * - Actions, `lib/` and flows may only `import type` from here. Only boot, triggers and
 *   scripts may value-import from `infra/`.
 */
import type http from 'node:http';
import type { FirebaseUser } from '@type/firebase';
import type { IdempotencyStore } from '@skuldai/flows-hoa';
import type { Models, State } from '@type/common';
import type { PaymentIntent } from '@type/order';

type LogFn = (message: string, meta?: Record<string, unknown>) => void;

export interface Ports {
    readonly log: { readonly debug: LogFn; readonly info: LogFn; readonly warn: LogFn; readonly error: LogFn };
    readonly clock: {
        readonly now: () => number;
        readonly date: () => Date;
        readonly uptimeSeconds: () => number;
        readonly sleep: (ms: number) => Promise<void>;
    };
    /** `token()`: 32 random bytes, base64url. Shop session tokens. */
    readonly ids: { readonly uuid: () => string; readonly token: () => string };
    readonly config: {
        readonly firebaseConfigured: () => boolean;
        readonly corsOrigins: () => string[];
        readonly port: () => number;
        readonly paymentsWebhookSecret: () => string | null;
    };
    readonly firebase: { readonly verifyIdToken: (idToken: string) => Promise<FirebaseUser> };
    readonly db: { readonly readyState: () => number };
    /** scrypt (`infra/passwords.ts`). `verify(password, null)` is false and takes as long as a real check. */
    readonly passwords: {
        readonly hash: (password: string) => Promise<string>;
        readonly verify: (password: string, stored: string | null) => Promise<boolean>;
    };
    /** Deterministic digests (`infra/hashing.ts`): hex sha256, hex HMAC-SHA256, constant-time compare. */
    readonly hashing: {
        readonly sha256: (value: string) => string;
        readonly hmacSha256: (secret: string, payload: string) => string;
        readonly safeEqual: (a: string, b: string) => boolean;
    };
    /** The payment provider (`infra/payments.ts`). */
    readonly payments: {
        readonly createIntent: (request: { orderId: string; amountCents: number; currency: string }) => Promise<PaymentIntent>;
    };
    readonly models: Models;
    /** Store of `withIdempotency` (@skuldai/flows-hoa): Idempotency-Key -> stored result. */
    readonly idempotency: IdempotencyStore;
}

export type Unsafe = Ports & {
    state: State;
    req?: http.IncomingMessage;
    res?: http.ServerResponse;
};
