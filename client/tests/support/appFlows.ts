/**
 * Runs the app's own UI flows (every file under src/flows) on the real engine and the real dom
 * trigger with fake ports: what a flow test starts from.
 */
import { ROUTE_SCOPED } from '@/triggers/dom';
import { ServerFlowError } from '@/lib/serverFlowError';
import { setAuthenticated } from '@/lib/storeActions';
import { fakePorts } from './fakePorts';
import { flowModules, startRuntime } from './runtime';

export const ADA = { _id: 'c1', email: 'ada@example.com', name: 'Ada Lovelace' };

export function startApp({ signedIn = false } = {}) {
  const fakes = fakePorts();
  if (signedIn) fakes.store.dispatch(setAuthenticated(ADA));
  const app = startRuntime(fakes, { modules: flowModules, scoped: ROUTE_SCOPED, scope: false });
  return { ...app, fakes, mocks: fakes.mocks, stop: () => app.runtime.stop() };
}

/** The error the server port throws for a non-2xx answer; `code` is the body's code when it has one. */
export const serverError = (status: number, code = `HTTP_${status}`, message = 'refused') =>
  new ServerFlowError({ status, code, message, retriable: status >= 500 });
