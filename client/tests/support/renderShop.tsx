/**
 * Renders an organism the way the app runs it: the real store, i18n and router around it, and the
 * real dom trigger with the app's UI flows listening on the document. Only the ports are fakes, so
 * a click goes organism → `flows:` event → flow → actions → fake server / nav / toast.
 */
import type { ReactElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n/config';
import { setAuthenticated } from '@/lib/storeActions';
import { startDomTrigger } from '@/triggers/dom';
import { ADA } from './appFlows';
import { fakePorts } from './fakePorts';
import { flowModules } from './runtime';

export function renderShop(ui: ReactElement, { signedIn = true } = {}) {
  const fakes = fakePorts();
  if (signedIn) fakes.store.dispatch(setAuthenticated(ADA));
  const runtime = startDomTrigger({ ports: fakes.ports, modules: flowModules, base: '/src/flows', target: document });

  const view = render(
    <Provider store={fakes.store}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{ui}</MemoryRouter>
      </I18nextProvider>
    </Provider>,
  );

  return {
    ...view,
    fakes,
    mocks: fakes.mocks,
    statusOf: (event: string) => fakes.state().flows.byEvent[event],
    /** Stops the trigger and unmounts: call it in `afterEach`. */
    stop: () => { runtime.stop(); cleanup(); },
  };
}
