import { describe, expect, it } from 'vitest';
import { startSession } from '@/actions/auth/startSession';
import { fakePorts } from '../../support/fakePorts';

const session = { token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: { _id: 'c1', email: 'ada@example.com', name: 'Ada' } };

describe('actions/auth/startSession', () => {
  it('keeps the session, signs the customer in on the store and greets them by name', () => {
    const fakes = fakePorts();
    startSession({ runId: 'run-1', session }, fakes.ports);

    expect(fakes.session()).toEqual(session);
    expect(fakes.state().account).toMatchObject({ status: 'authenticated', customer: session.customer });
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('auth.welcome', 'success', { name: 'Ada' });
  });

  it('takes the token off the flow data: later steps and the run log never see it', () => {
    const fakes = fakePorts();
    const out = startSession({ runId: 'run-1', session }, fakes.ports);

    expect(out).toEqual({ runId: 'run-1', session: { customer: session.customer } });
    expect(JSON.stringify(out)).not.toContain('t-1');
  });

  it('greets a customer without a name by email', () => {
    const fakes = fakePorts();
    startSession({ session: { token: 't-2', expiresAt: '2031-01-01T00:00:00.000Z', customer: { _id: 'c2', email: 'bob@example.com' } } } as never, fakes.ports);
    expect(fakes.mocks.toast.show).toHaveBeenCalledWith('auth.welcome', 'success', { name: 'bob@example.com' });
  });
});
