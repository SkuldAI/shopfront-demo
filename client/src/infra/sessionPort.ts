/** The `session` port: how the sign-in, sign-up and sign-out flows keep or forget the shop session. */
import { clearSession, writeSession } from './session';
import type { Ports } from './unsafe';

export function createSessionPort(): Ports['session'] {
  return {
    start: (session) => { writeSession({ token: session.token, expiresAt: session.expiresAt, customer: session.customer }); },
    end: () => { clearSession(); },
  };
}
