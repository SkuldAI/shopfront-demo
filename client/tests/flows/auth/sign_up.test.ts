import { afterEach, describe, expect, it } from 'vitest';
import { ADA, serverError, startApp } from '../../support/appFlows';
import { deferred, flush } from '../../support/fakePorts';

const DETAIL = { email: 'ada@example.com', password: 'correct horse', name: 'Ada Lovelace' };

describe('flows/auth/sign_up', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('calls auth/signup, starts the session, signs the customer in and opens the catalogue', async () => {
    app = startApp();
    app.mocks.server.call.mockResolvedValue({ token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: ADA });

    expect(app.emit('auth.sign-up', DETAIL)).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('auth/signup', expect.objectContaining({ input: DETAIL, runId: 'id-1' }));
    expect(app.fakes.session()).toEqual({ token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: ADA });
    expect(app.fakes.state().account).toMatchObject({ status: 'authenticated', customer: ADA });
    expect(app.mocks.toast.show.mock.calls).toEqual([['auth.welcome', 'success', { name: 'Ada Lovelace' }]]);
    expect(app.mocks.nav.go.mock.calls).toEqual([['/']]);
    expect(app.statusOf('auth.sign-up')).toMatchObject({ status: 'done', flowId: 'auth/sign_up', error: null });
  });

  it.each([
    [409, 'auth.errors.emailTaken'],
    [400, 'auth.errors.invalidInput'],
  ])('a %i answer explains itself (%s) and leaves the visitor where they are', async (status, key) => {
    app = startApp();
    app.mocks.server.call.mockRejectedValue(serverError(status));

    app.emit('auth.sign-up', DETAIL);
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([[key, 'error']]);
    expect(app.fakes.session()).toBeNull();
    expect(app.fakes.state().account.status).not.toBe('authenticated');
    expect(app.mocks.nav.go).not.toHaveBeenCalled();
    expect(app.statusOf('auth.sign-up')).toMatchObject({ status: 'done' });
  });

  it('an unexpected failure is reported to the monitor', async () => {
    app = startApp();
    app.mocks.server.call.mockRejectedValue(serverError(500));
    app.emit('auth.sign-up', DETAIL);
    await flush();
    expect(app.mocks.toast.show.mock.calls).toEqual([['auth.errors.failed', 'error']]);
    expect(app.mocks.monitor.captureError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ code: 'HTTP_500' }));
    expect(app.fakes.session()).toBeNull();
  });

  it('a second submit while the first is in flight is dropped: one request', async () => {
    app = startApp();
    const pending = deferred<unknown>();
    app.mocks.server.call.mockImplementation(() => pending.promise);

    app.emit('auth.sign-up', DETAIL);
    await flush();
    app.emit('auth.sign-up', DETAIL);
    await flush();
    expect(app.names('auth.sign-up')).toEqual(['running', 'dropped']);

    pending.resolve({ token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: ADA });
    await flush();
    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.session.start).toHaveBeenCalledTimes(1);
    expect(app.statusOf('auth.sign-up')).toMatchObject({ status: 'done' });
  });

  it('does not call the server with a password shorter than 8 characters', async () => {
    app = startApp();
    app.emit('auth.sign-up', { email: 'ada@example.com', password: 'short' });
    await flush();
    expect(app.statusOf('auth.sign-up')).toMatchObject({ status: 'invalid', error: { code: 'INVALID_DETAIL' } });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
