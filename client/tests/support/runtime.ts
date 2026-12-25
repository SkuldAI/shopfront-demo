/**
 * Runs UI flows on the real engine and the real dom trigger, in plain Node: the trigger listens
 * on an `EventTarget` instead of the document, and every port is a fake.
 *
 * `flowModules` are the REAL client flows (the files under src/flows). By default `startRuntime`
 * runs the fixture flows of ./fixtureFlows.ts, route-scoped under `cart/`. A test of a real flow
 * starts them with `startApp()` (./appFlows.ts) instead.
 */
import type { RunStatus } from '@skuldai/dom-trigger';
import { startDomTrigger } from '@/triggers/dom';
import type { Fakes } from './fakePorts';
import { FIXTURE_SCOPE, fixtureFlowModules } from './fixtureFlows';

export const flowModules = import.meta.glob('/src/flows/**/*.ts', { eager: true });

interface RuntimeOptions {
  /** `false`: do not hold the route scope (nothing scoped listens). */
  scope?: boolean;
  modules?: Record<string, unknown>;
  /** Route-scoped flow-id prefixes of `modules`. */
  scoped?: readonly string[];
  /** The scope prefix to hold. */
  hold?: string;
}

export function startRuntime(fakes: Fakes, options: RuntimeOptions = {}) {
  const { modules = fixtureFlowModules, scoped = [FIXTURE_SCOPE], hold = FIXTURE_SCOPE } = options;
  const target = new EventTarget();
  const runtime = startDomTrigger({ ports: fakes.ports, modules, base: '/src/flows', target, scoped });
  const statuses: RunStatus[] = [];
  runtime.trigger.onStatus((status) => statuses.push(status));

  /** Dispatches `flows:<event>` like a component would. True when a flow handled it. */
  const emit = (event: string, detail: unknown = {}) =>
    !target.dispatchEvent(new CustomEvent(`flows:${event}`, { detail, bubbles: true, cancelable: true }));

  // Announcements made through the dom port reach the same trigger, as they do on the document.
  fakes.mocks.dom.emit.mockImplementation(((event: string, detail: unknown) => emit(event, detail)) as never);

  return {
    runtime,
    emit,
    statuses,
    /** Holds the route scope, like a page does while it is mounted. */
    release: options.scope === false ? () => undefined : runtime.trigger.scope(hold),
    statusOf: (event: string) => fakes.state().flows.byEvent[event],
    names: (event: string) => statuses.filter((s) => s.event === event).map((s) => s.status),
  };
}
