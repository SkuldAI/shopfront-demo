/**
 * Deterministic digests for actions, exposed as the `hashing` port (actions never import
 * `node:crypto`): session token hashes and the payment webhook signature.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function sha256(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hmacSha256(secret: string, payload: string): string {
    return createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

/** Constant-time string comparison. Different lengths are simply unequal. */
export function safeEqual(a: string, b: string): boolean {
    const left = Buffer.from(a, 'utf8');
    const right = Buffer.from(b, 'utf8');
    return left.length === right.length && timingSafeEqual(left, right);
}
