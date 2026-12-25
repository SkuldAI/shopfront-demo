import { hashPassword, verifyPassword } from '@infra/passwords';
import { hmacSha256, safeEqual, sha256 } from '@infra/hashing';
import { createSandboxIntent } from '@infra/payments';

describe('infra/passwords (scrypt)', () => {
    it('hashes with a random salt and verifies only the right password', async () => {
        const first = await hashPassword('correct horse');
        const second = await hashPassword('correct horse');

        expect(first).toMatch(/^scrypt\$16384\$8\$1\$[\w-]+\$[\w-]+$/);
        expect(first).not.toBe(second);
        expect(first).not.toContain('correct horse');
        await expect(verifyPassword('correct horse', first)).resolves.toBe(true);
        await expect(verifyPassword('wrong horse', first)).resolves.toBe(false);
    });

    it('answers false for a missing or malformed hash', async () => {
        await expect(verifyPassword('anything', null)).resolves.toBe(false);
        await expect(verifyPassword('anything', 'md5$abc')).resolves.toBe(false);
    });
});

describe('infra/hashing', () => {
    it('computes hex sha256 and HMAC-SHA256', () => {
        expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
        // RFC 4231 test case 2.
        expect(hmacSha256('Jefe', 'what do ya want for nothing?')).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    });

    it('compares in constant time and treats different lengths as unequal', () => {
        expect(safeEqual('abc', 'abc')).toBe(true);
        expect(safeEqual('abc', 'abd')).toBe(false);
        expect(safeEqual('abc', 'abcd')).toBe(false);
    });
});

describe('infra/payments (sandbox)', () => {
    it('creates an intent with a client secret', async () => {
        const intent = await createSandboxIntent({ orderId: 'o1', amountCents: 1299, currency: 'USD' });
        expect(intent.id).toMatch(/^pi_[a-f0-9]{32}$/);
        expect(intent.clientSecret.startsWith(`${intent.id}_secret_`)).toBe(true);
    });

    it('refuses a non-positive or fractional amount', async () => {
        await expect(createSandboxIntent({ orderId: 'o1', amountCents: 0, currency: 'USD' })).rejects.toThrow();
        await expect(createSandboxIntent({ orderId: 'o1', amountCents: 9.99, currency: 'USD' })).rejects.toThrow();
    });
});
