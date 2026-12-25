/**
 * Shop authentication. Reads `Authorization: Bearer <session token>`, finds the unexpired session
 * by the token's sha256 and loads its customer onto `data.customer` (a projection, never the
 * document: it carries the password hash).
 *
 * The token is read from the header only, never from the URL (`?token=`): URLs end up in logs.
 */
import { HttpError } from '@lib/httpError';
import { bearerToken } from '@lib/customerAuth';
import { toCustomerResponse } from '@lib/shopResponse';
import type { Unsafe } from '@infra/unsafe';

interface SessionData {
    headers?: { authorization?: string; [key: string]: any };
}

export async function requireSession(data: SessionData, unsafe: Pick<Unsafe, 'models' | 'hashing' | 'clock'>) {
    const token = bearerToken(data.headers?.authorization);

    if (!token) {
        throw new HttpError(401, 'missing session token');
    }

    const session = await unsafe.models.Session.findOne({
        tokenHash: unsafe.hashing.sha256(token),
        expiresAt: { $gt: unsafe.clock.date() },
    });
    const customer = session ? await unsafe.models.Customer.findById(session.customerId) : null;

    if (!customer) {
        throw new HttpError(401, 'invalid or expired session');
    }

    return { ...data, customer: toCustomerResponse(customer) };
}
