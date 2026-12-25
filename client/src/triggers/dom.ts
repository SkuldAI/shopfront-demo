/**
 * The dom trigger: decides WHEN a UI flow runs (a `flows:<domain>.<verb>` CustomEvent reached
 * the document) and reports every run's status to the store.
 *
 * Started ONCE from main.tsx, outside React, so StrictMode's double mount cannot abort running
 * flows. Stopped on `import.meta.hot.dispose`, so HMR never leaves a listener of the old module.
 *
 * Route scoping is dom-trigger's own (0.2): flows whose id starts with a prefix in
 * `ROUTE_SCOPED` are registered as *scoped*, so they only listen while a page holds a scope
 * (`<FlowScope prefix="<domain>/">`, see FlowScope.tsx → `trigger.scope(prefix)`). Scopes are
 * reference-counted; the last release removes those listeners and aborts their runs.
 */
import { Flows } from '@skuldai/flows/core';
import { DomTrigger, type RunStatus } from '@skuldai/dom-trigger';
import { serializeError } from '@/lib/flowErrors';
import { flowStatusChanged } from '@/store/slices/flowsSlice';
import type { Ports } from '@/infra/unsafe';

/**
 * Flow-id prefixes that only listen while their route is mounted, e.g. `'cart/'`.
 * Empty: every shop flow either starts in the header, which is on every page (`auth/sign_out`),
 * or travels between pages while it runs (sign in, buy, place the order), so none is scoped to
 * one route. A flow that lives and ends on a single page may be listed here, with a
 * `<FlowScope>` in that page.
 */
export const ROUTE_SCOPED: readonly string[] = [];

export interface DomRuntimeOptions {
  ports: Ports;
  /** `import.meta.glob('./flows/**\/*.ts', { eager: true })` */
  modules: Record<string, unknown>;
  /** Directory prefix of the glob keys. */
  base?: string;
  /** Where to listen. Default: the document. */
  target?: EventTarget;
  /** Route-scoped flow-id prefixes. Default: `ROUTE_SCOPED`. */
  scoped?: readonly string[];
}

export interface DomRuntime {
  flows: Flows;
  /** `trigger.scope(prefix)` holds a route scope and returns its (idempotent) release. */
  trigger: DomTrigger;
  stop(): void;
}

let current: DomRuntime | null = null;

export function startDomTrigger({ ports, modules, base = './flows', target, scoped = ROUTE_SCOPED }: DomRuntimeOptions): DomRuntime {
  current?.stop();

  const isRouteScoped = (flowId: string) => scoped.some((prefix) => flowId.startsWith(prefix));

  // structuredClone between actions: `undefined`, Dates and nested data survive (JSON would drop them).
  const flows = new Flows({ ports, clone: 'structured' });

  const trigger = new DomTrigger(flows, {
    target,
    runId: ports.ids.uuid,
    // Called for `error` (the flow rejected) and `invalid` (the detail failed the flow's `input`).
    onError: (error, info) => ports.monitor.captureError(error, { ...info }),
  });

  // Registers the flows on the engine and their dom triggers (with each flow's `input` schema).
  trigger.registerModules(modules, { base, registerFlows: true, scoped: isRouteScoped });

  const unsubscribe = trigger.onStatus(({ status, flowId, event, runId, error }: RunStatus) => {
    ports.store.dispatch(flowStatusChanged({ status, flowId, event, runId, error: serializeError(error) }));
  });

  const runtime: DomRuntime = {
    flows,
    trigger,
    stop() {
      trigger.stop();
      unsubscribe();
      if (current === runtime) current = null;
    },
  };

  trigger.start();
  current = runtime;
  return runtime;
}

/** Holds a route scope on the running trigger. A no-op (with a no-op release) before it started. */
export function scopeFlows(prefix: string): () => void {
  return current ? current.trigger.scope(prefix) : () => undefined;
}
