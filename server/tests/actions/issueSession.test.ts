import { issueSession } from '@actions/auth/issueSession';
import { sha256, hmacSha256, safeEqual } from '@infra/hashing';
import { SESSION_TTL_MS } from '@lib/customerAuth';
import { NOW, fakeClock } from '../support/fakes';
import { fakeShop } from '../support/shopFakes';

describe('issueSession', () => {
    it('returns the token once and stores only its sha256, with an expiry', async () => {
        const shop = fakeShop();
        const unsafe = { models: shop.models, ids: { uuid: jest.fn(), token: jest.fn(() => 'tok-123') }, hashing: { sha256, hmacSha256, safeEqual }, clock: fakeClock() };
        const customer = { _id: 'c'.repeat(24), email: 'sam@example.com', name: null };

        const out = await issueSession({ customer }, unsafe);
        const expiresAt = new Date(NOW.getTime() + SESSION_TTL_MS);

        expect(out.session).toEqual({ token: 'tok-123', expiresAt: expiresAt.toISOString() });
        expect(shop.sessions.docs).toHaveLength(1);
        expect(shop.sessions.docs[0]).toMatchObject({ customerId: customer._id, tokenHash: sha256('tok-123'), expiresAt });
        expect(JSON.stringify(shop.sessions.docs)).not.toContain('tok-123');
    });
});
