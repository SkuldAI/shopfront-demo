import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Asks the server to create a customer account and sign the new customer in.
 *
 * @reads data.detail - email, password and an optional name from the sign-up form
 * @writes data.session - the session token, its expiry and the new customer
 * @effect server.call - server flow `auth/signup`; 409 when the email already has an account
 */
export async function signUpOnServer<T extends TriggerData<{ email: string; password: string; name?: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const session = await unsafe.server.call('auth/signup', { input: data.detail, signal: signalOf(ctx), runId: data.runId });
  return { ...data, session };
}
