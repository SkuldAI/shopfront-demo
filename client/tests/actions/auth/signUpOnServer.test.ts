import { describe, expect, it } from 'vitest';
import { signUpOnServer } from '@/actions/auth/signUpOnServer';
import { ServerFlowError } from '@/lib/serverFlowError';
import { fakePorts, triggered } from '../../support/fakePorts';

describe('actions/auth/signUpOnServer', () => {
  it('calls auth/signup with the event detail, the run id and the abort signal, and puts the answer on the flow data', async () => {
    const { ports, mocks } = fakePorts();
    const answer = { token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: { _id: 'c1', email: 'ada@example.com', name: 'Ada' } };
    mocks.server.call.mockResolvedValue(answer);
    const { signal } = new AbortController();

    const out = await signUpOnServer(triggered({ email: 'ada@example.com', password: 'correct horse', name: 'Ada' }), ports, { signal } as never);

    expect(mocks.server.call).toHaveBeenCalledTimes(1);
    expect(mocks.server.call).toHaveBeenCalledWith('auth/signup', { input: { email: 'ada@example.com', password: 'correct horse', name: 'Ada' }, signal, runId: 'run-1' });
    expect(out).toMatchObject({ session: answer });
    expect(out).toMatchObject({ runId: 'run-1', detail: { email: 'ada@example.com', password: 'correct horse', name: 'Ada' } });
  });

  it('lets the server error through: the flow decides what the customer sees', async () => {
    const { ports, mocks } = fakePorts();
    const error = new ServerFlowError({ status: 409, code: 'HTTP_409', message: 'conflict', retriable: false });
    mocks.server.call.mockRejectedValue(error);

    await expect(signUpOnServer(triggered({ email: 'ada@example.com', password: 'correct horse', name: 'Ada' }), ports)).rejects.toBe(error);
  });
});
