import { describe, expect, it } from 'vitest';
import { endSession } from '@/actions/auth/endSession';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied, setAuthenticated } from '@/lib/storeActions';
import { fakePorts } from '../../support/fakePorts';

describe('actions/auth/endSession', () => {
  it('drops the session, every cached read and the store state of the customer who leaves', () => {
    const fakes = fakePorts();
    const customer = { _id: 'c1', email: 'ada@example.com', name: 'Ada' };
    fakes.mocks.session.start({ token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer });
    fakes.store.dispatch(setAuthenticated(customer));
    fakes.store.dispatch(discountApplied('WELCOME10'));
    fakes.seedCache(queryKeys.cart.current(null), { items: [] });
    const data = { runId: 'run-1' };

    expect(endSession(data, fakes.ports)).toBe(data);

    expect(fakes.mocks.session.end).toHaveBeenCalledTimes(1);
    expect(fakes.session()).toBeNull();
    expect(fakes.mocks.cache.clear).toHaveBeenCalledTimes(1);
    expect(fakes.cached(queryKeys.cart.current(null))).toBeUndefined();
    expect(fakes.state().account).toMatchObject({ status: 'anonymous', customer: null });
    expect(fakes.state().shopUi.discountCode).toBeNull();
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('auth.signedOut', 'info');
  });

  it('is safe when nobody is signed in', () => {
    const fakes = fakePorts();
    endSession({}, fakes.ports);
    expect(fakes.state().account.status).toBe('anonymous');
  });
});
