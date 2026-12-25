import { requireSession } from '@actions/auth/requireSession';
import { sha256, hmacSha256, safeEqual } from '@infra/hashing';
import { NOW, fakeClock } from '../support/fakes';
import { fakeShop } from '../support/shopFakes';

function setup() {
    const shop = fakeShop();
    const customer = shop.addCustomer();
    const unsafe = { models: shop.models, hashing: { sha256, hmacSha256, safeEqual }, clock: fakeClock() };
    return { shop, customer, unsafe };
}

describe('requireSession', () => {
    it('loads the customer of a live session onto data.customer, without the password hash', async () => {
        const { shop, customer, unsafe } = setup();
        const out = await requireSession({ headers: { authorization: shop.signIn(customer) } }, unsafe);

        expect(out.customer).toEqual({ _id: customer._id, email: 'sam@example.com', name: 'Sam' });
        expect(JSON.stringify(out)).not.toContain('hashed:');
    });

    it('looks the session up by the sha256 of the token, never the token itself', async () => {
        const { shop, customer, unsafe } = setup();
        await requireSession({ headers: { authorization: shop.signIn(customer) } }, unsafe);

        const filter = shop.sessions.model.findOne.mock.calls[0]![0];
        expect(filter.tokenHash).toBe(sha256(`session-${customer._id}`));
        expect(filter.expiresAt).toEqual({ $gt: NOW });
    });

    it.each([
        ['no header', undefined, 'missing session token'],
        ['a non-Bearer header', 'Basic abc', 'missing session token'],
        ['an unknown token', 'Bearer nope', 'invalid or expired session'],
    ])('answers 401 for %s', async (_name, authorization, description) => {
        const { unsafe } = setup();
        await expect(requireSession({ headers: { authorization } }, unsafe)).rejects.toMatchObject({ status: 401, description });
    });

    it('answers 401 for an expired session', async () => {
        const { shop, customer, unsafe } = setup();
        const authorization = shop.signIn(customer, new Date(NOW.getTime() - 1));
        await expect(requireSession({ headers: { authorization } }, unsafe)).rejects.toMatchObject({ status: 401 });
    });
});
