import { describe, expect, it } from 'vitest';
import { requireCustomer } from '@/actions/auth/requireCustomer';
import { setAnonymous, setAuthenticated } from '@/lib/storeActions';
import { fakePorts } from '../../support/fakePorts';

describe('actions/auth/requireCustomer', () => {
  it('lets a signed-in customer through with the flow data untouched', () => {
    const fakes = fakePorts();
    fakes.store.dispatch(setAuthenticated({ _id: 'c1', email: 'ada@example.com', name: 'Ada' }));
    const data = { runId: 'run-1', detail: { productId: 'p1' } };

    expect(requireCustomer(data, fakes.ports)).toBe(data);
    expect(fakes.mocks.nav.go).not.toHaveBeenCalled();
    expect(fakes.mocks.toast.show).not.toHaveBeenCalled();
  });

  it('sends a visitor to sign in and ends the flow there', () => {
    const fakes = fakePorts();
    fakes.store.dispatch(setAnonymous());

    const out = requireCustomer({ runId: 'run-1' }, fakes.ports);

    expect(out).toEqual({ runId: 'run-1', signInRequired: true, $$: { done: true } });
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('auth.signInFirst', 'info');
    expect(fakes.mocks.nav.go).toHaveBeenCalledWith('/login');
  });

  it('treats a session that is still being restored as not signed in', () => {
    const fakes = fakePorts();
    expect(fakes.state().account.status).not.toBe('authenticated');
    expect(requireCustomer({}, fakes.ports)).toMatchObject({ signInRequired: true });
  });
});
