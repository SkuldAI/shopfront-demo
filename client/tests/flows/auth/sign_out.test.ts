import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import { ADA, startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/auth/sign_out', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('ends the session and clears everything that belonged to the customer, without a server call', async () => {
    app = startApp({ signedIn: true });
    app.mocks.session.start({ token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: ADA });
    app.fakes.store.dispatch(discountApplied('WELCOME10'));
    app.fakes.seedCache(queryKeys.orders.list(), { items: [{ _id: 'o1' }] });

    expect(app.emit('auth.sign-out', {})).toBe(true);
    await flush();

    expect(app.fakes.session()).toBeNull();
    expect(app.fakes.cached(queryKeys.orders.list())).toBeUndefined();
    expect(app.fakes.state().account).toMatchObject({ status: 'anonymous', customer: null });
    expect(app.fakes.state().shopUi.discountCode).toBeNull();
    expect(app.mocks.toast.show.mock.calls).toEqual([['auth.signedOut', 'info']]);
    expect(app.mocks.server.call).not.toHaveBeenCalled();
    // The reset wipes the run statuses too, so the last thing the store holds is this run's end.
    expect(app.names('auth.sign-out')).toEqual(['running', 'done']);
  });
});
