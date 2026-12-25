/**
 * The typed contract between UI actions and the outside world. TYPES ONLY, no runtime imports.
 *
 * `Ports` are built once in `infra/ports.ts`, handed to `new Flows({ ports })` and deep-frozen by
 * the framework. UI actions read them from their 2nd parameter, `unsafe`, and declare the
 * smallest `Pick<Unsafe, ...>` they need. Actions and `lib/` never touch `document`, `window`,
 * storage, `fetch` or React: only `infra/` does, behind these ports.
 */
import type { UnknownAction } from '@reduxjs/toolkit';
import type { ServerFlowId, ServerFlows } from '@/infra/contracts.gen';
import type { UiEvents } from '@/events/events.gen';
import type { RootState } from '@/store';
import type { Session } from '@/types/shop';

export type ToastTone = 'success' | 'error' | 'info';

export interface CallOptions<I> {
  /** Validated by the server flow's `input` schema. `:params` of the route are taken from it. */
  input: I;
  /** Sent as `Idempotency-Key`: the server replays the stored result for a repeated key. */
  idempotencyKey?: string;
  signal?: AbortSignal;
  /** The UI flow's runId, sent as `X-Flow-Trace` so server logs can be matched to it. */
  runId?: string;
}

export interface Ports {
  readonly store: {
    readonly dispatch: (action: UnknownAction) => void;
    readonly select: <T>(selector: (state: RootState) => T) => T;
  };
  readonly cache: {
    readonly invalidate: (key: readonly unknown[]) => void;
    /** `value` may be an updater `(old) => next`, like `queryClient.setQueryData`. */
    readonly set: <T>(key: readonly unknown[], value: T | ((old: T | undefined) => T)) => void;
    /**
     * Drops every cached query: what one customer loaded is never shown to the next.
     *
     * @mutates
     */
    readonly clear: () => void;
  };
  readonly server: {
    /**
     * Calls a server flow by id, with the session token of `session`. Throws
     * `ServerFlowError { status, code, message, retriable }`.
     *
     * @tag api:shop-api
     */
    readonly call: <K extends ServerFlowId>(flowId: K, options: CallOptions<ServerFlows[K]['input']>) => Promise<ServerFlows[K]['output']>;
  };
  /** The shop session of this browser: the token every API request carries (`infra/session.ts`). */
  readonly session: {
    /**
     * Keeps the session a sign-in or sign-up returned, so later requests are authenticated.
     *
     * @mutates
     */
    readonly start: (session: Session) => void;
    /**
     * Forgets the session: later requests carry no token.
     *
     * @mutates
     */
    readonly end: () => void;
  };
  readonly dom: {
    /** Announces a fact on the document: `flows:<event>`. True when a trigger handled it. */
    readonly emit: <K extends keyof UiEvents & string>(event: K, detail: UiEvents[K]) => boolean;
  };
  readonly nav: { readonly go: (path: string) => void; readonly back: () => void };
  /** `key` is an i18n key (en + he), never display text. */
  readonly toast: { readonly show: (key: string, tone?: ToastTone, params?: Record<string, unknown>) => void };
  readonly clock: { readonly now: () => number; readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void> };
  readonly ids: { readonly uuid: () => string };
  readonly log: {
    readonly debug: (message: string, meta?: unknown) => void;
    readonly info: (message: string, meta?: unknown) => void;
    readonly warn: (message: string, meta?: unknown) => void;
    readonly error: (message: string, meta?: unknown) => void;
  };
  /** Error reporting. A console stub for now: swap the implementation for Sentry or similar. */
  readonly monitor: { readonly captureError: (error: unknown, context?: Record<string, unknown>) => void };
}

/** What a UI action receives as its 2nd parameter: the ports plus the per-run `state`. */
export type Unsafe = Ports & { state: Record<string, unknown> };
