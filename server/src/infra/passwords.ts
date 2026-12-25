/**
 * Password hashing for shop customers: scrypt from `node:crypto`, exposed as the `passwords` port
 * so actions never import a Node built-in.
 *
 * Stored format: `scrypt$<N>$<r>$<p>$<salt b64url>$<hash b64url>`. The cost parameters are kept
 * with every hash, so they can be raised later without breaking stored passwords.
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import type { ScryptOptions } from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const COST = { N: 16384, r: 8, p: 1 };

function scrypt(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scryptCallback(password, salt, keyLength, options, (error, key) => (error ? reject(error) : resolve(key)));
    });
}

export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const key = await scrypt(password, salt, KEY_LENGTH, COST);
    return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

/**
 * Compares in constant time. A missing `stored` hash (unknown email) still pays for one scrypt
 * run, so "no such customer" and "wrong password" take the same time.
 */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
    const parts = stored?.split('$') ?? [];
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
        await scrypt(password, Buffer.alloc(SALT_BYTES), KEY_LENGTH, COST);
        return false;
    }

    const [, N, r, p, salt, hash] = parts as [string, string, string, string, string, string];
    const expected = Buffer.from(hash, 'base64url');
    const actual = await scrypt(password, Buffer.from(salt, 'base64url'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
}
