// @vitest-environment jsdom
/**
 * The sign-in and sign-up forms, from the keyboard to the server port: what is typed is what
 * `auth/login` / `auth/signup` receive, a bad form never leaves the browser, and the button
 * cannot be pressed twice.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { SignInForm } from '@/components/organisms/auth/SignInForm';
import { SignUpForm } from '@/components/organisms/auth/SignUpForm';
import { ADA, serverError } from '../support/appFlows';
import { deferred } from '../support/fakePorts';
import { renderShop } from '../support/renderShop';

const SESSION = { token: 't-1', expiresAt: '2031-01-01T00:00:00.000Z', customer: ADA };

describe('SignInForm', () => {
  let view: ReturnType<typeof renderShop>;
  afterEach(() => view.stop());

  it('signs in with the typed email and password, then opens the catalogue', async () => {
    view = renderShop(<SignInForm />, { signedIn: false });
    const pending = deferred<unknown>();
    view.mocks.server.call.mockImplementation(() => pending.promise);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Email'), '  ada@example.com ');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(view.mocks.server.call).toHaveBeenCalledTimes(1));
    expect(view.mocks.server.call).toHaveBeenCalledWith('auth/login', expect.objectContaining({ input: { email: 'ada@example.com', password: 'correct horse' } }));
    // While the request is out the form is busy and cannot be sent again.
    const busy = await screen.findByRole('button', { name: /Signing in…/ });
    expect(busy).toHaveProperty('disabled', true);
    expect(screen.getByLabelText('Email')).toHaveProperty('disabled', true);

    pending.resolve(SESSION);
    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/'));
    expect(view.fakes.session()).toEqual(SESSION);
    expect(view.fakes.state().account).toMatchObject({ status: 'authenticated', customer: ADA });
    expect(view.mocks.toast.show).toHaveBeenCalledWith('auth.welcome', 'success', { name: 'Ada Lovelace' });
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveProperty('disabled', false);
  });

  it('an empty form shows what is missing and asks the server nothing', async () => {
    view = renderShop(<SignInForm />, { signedIn: false });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect((await screen.findAllByRole('alert')).map((alert) => alert.textContent)).toEqual(['Enter your email', 'Enter your password']);
    expect(view.mocks.server.call).not.toHaveBeenCalled();
    expect(view.statusOf('auth.sign-in')).toBeUndefined();
  });

  it('wrong credentials: the visitor is told, stays on the form and can try again', async () => {
    view = renderShop(<SignInForm />, { signedIn: false });
    view.mocks.server.call.mockRejectedValue(serverError(401));
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(view.mocks.toast.show).toHaveBeenCalledWith('auth.errors.invalidCredentials', 'error'));
    expect(view.mocks.nav.go).not.toHaveBeenCalled();
    expect(view.fakes.session()).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toHaveProperty('disabled', false));
    expect(screen.getByLabelText('Email')).toHaveProperty('value', 'ada@example.com');
  });

  it('links to sign up', () => {
    view = renderShop(<SignInForm />, { signedIn: false });
    expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe('/signup');
  });
});

describe('SignUpForm', () => {
  let view: ReturnType<typeof renderShop>;
  afterEach(() => view.stop());

  it('creates the account with name, email and password, then opens the catalogue signed in', async () => {
    view = renderShop(<SignUpForm />, { signedIn: false });
    view.mocks.server.call.mockResolvedValue(SESSION);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Name'), ' Ada Lovelace ');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Create an account' }));

    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/'));
    expect(view.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(view.mocks.server.call).toHaveBeenCalledWith('auth/signup', expect.objectContaining({
      input: { email: 'ada@example.com', password: 'correct horse', name: 'Ada Lovelace' },
    }));
    expect(view.fakes.session()).toEqual(SESSION);
    expect(view.fakes.state().account.status).toBe('authenticated');
  });

  it('leaves the name out when it is empty', async () => {
    view = renderShop(<SignUpForm />, { signedIn: false });
    view.mocks.server.call.mockResolvedValue(SESSION);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Create an account' }));

    await waitFor(() => expect(view.mocks.server.call).toHaveBeenCalledTimes(1));
    expect(view.mocks.server.call.mock.calls[0]![1]).toMatchObject({ input: { email: 'ada@example.com', password: 'correct horse' } });
    expect((view.mocks.server.call.mock.calls[0]![1] as { input: object }).input).not.toHaveProperty('name');
  });

  it('a bad email and a short password are caught in the form', async () => {
    view = renderShop(<SignUpForm />, { signedIn: false });
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create an account' }));

    expect((await screen.findAllByRole('alert')).map((alert) => alert.textContent)).toEqual(['Enter a valid email', 'Use at least 8 characters']);
    expect(view.mocks.server.call).not.toHaveBeenCalled();
  });

  it('an email that is taken: the visitor is told and no session starts', async () => {
    view = renderShop(<SignUpForm />, { signedIn: false });
    view.mocks.server.call.mockRejectedValue(serverError(409));
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Create an account' }));

    await waitFor(() => expect(view.mocks.toast.show).toHaveBeenCalledWith('auth.errors.emailTaken', 'error'));
    expect(view.fakes.session()).toBeNull();
    expect(view.mocks.nav.go).not.toHaveBeenCalled();
  });
});
