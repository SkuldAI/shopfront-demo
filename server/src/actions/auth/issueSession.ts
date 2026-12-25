/**
 * Starts a shop session for `data.customer` (signup and login). The token is random (`ids`
 * port) and returned once, on `data.session`; only its sha256 is stored, with an expiry.
 */
import { SESSION_TTL_MS } from '@lib/customerAuth';
import type { Unsafe } from '@infra/unsafe';
import type { CustomerResponse } from '@type/customer';

export async function issueSession(
    data: { customer: CustomerResponse },
    unsafe: Pick<Unsafe, 'models' | 'ids' | 'hashing' | 'clock'>,
) {
    const token = unsafe.ids.token();
    const expiresAt = new Date(unsafe.clock.now() + SESSION_TTL_MS);

    await unsafe.models.Session.create({
        customerId: data.customer._id,
        tokenHash: unsafe.hashing.sha256(token),
        expiresAt,
    });

    return { ...data, session: { token, expiresAt: expiresAt.toISOString() } };
}
