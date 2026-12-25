import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Asks the server to sign the customer in with their email and password.
 *
 * @reads data.detail - the credentials typed into the sign-in form
 * @writes data.session - the session token, its expiry and the customer
 * @effect server.call - server flow `auth/login`; 401 for a wrong email or password
 */
export async function signInOnServer<T extends TriggerData<{ email: string; password: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const session = await unsafe.server.call('auth/login', { input: data.detail, signal: signalOf(ctx), runId: data.runId });
  return { ...data, session };
}
