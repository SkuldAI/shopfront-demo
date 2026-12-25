/** auth/signup and auth/login with fake ports: own session tokens, no Firebase. */
import signup, * as signupFlow from '../../src/flows/auth/signup';
import login, * as loginFlow from '../../src/flows/auth/login';
import { sha256 } from '@infra/hashing';
import { INVALID_CREDENTIALS } from '@lib/customerAuth';
import { fakeShop, shopFlows } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    const { ports, run } = shopFlows(shop, { 'auth/signup': signup, 'auth/login': login });
    return {
        shop,
        ports,
        signup: (body: unknown) => run('auth/signup', { body }),
        login: (body: unknown) => run('auth/login', { body }),
    };
}

describe('auth/signup', () => {
    it('declares POST /api/auth/signup', () => {
        expect(signupFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'auth/signup' }]);
    });

    it('creates the customer with a hashed password and answers 201 with a session token', async () => {
        const { shop, signup } = build();
        const out = await signup({ email: ' Sam@Example.com ', password: 'correct horse', name: 'Sam' });

        expect(out.status).toBe(201);
        expect(signupFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result).toMatchObject({ token: expect.any(String), customer: { email: 'sam@example.com', name: 'Sam' } });
        expect(shop.customers.docs[0]).toMatchObject({ email: 'sam@example.com', passwordHash: 'hashed:correct horse' });
        expect(shop.sessions.docs[0]!.tokenHash).toBe(sha256(out.response.result.token));
        expect(JSON.stringify(out)).not.toContain('hashed:');
    });

    it('answers 409 when the email already has an account (any case)', async () => {
        const { shop, signup } = build();
        await signup({ email: 'sam@example.com', password: 'correct horse' });
        await expect(signup({ email: 'SAM@example.com', password: 'another one' })).rejects.toMatchObject({ status: 409 });
        expect(shop.customers.docs).toHaveLength(1);
        expect(shop.sessions.docs).toHaveLength(1);
    });

    it.each([
        ['a short password', { email: 'sam@example.com', password: 'short' }, /password: must be at least 8 characters/],
        ['an invalid email', { email: 'not-an-email', password: 'correct horse' }, /email: must be a valid email/],
        ['no body', undefined, /email/],
    ])('answers 400 for %s', async (_name, body, message) => {
        const { shop, signup } = build();
        await expect(signup(body)).rejects.toMatchObject({ status: 400, description: expect.stringMatching(message) });
        expect(shop.customers.docs).toHaveLength(0);
    });
});

describe('auth/login', () => {
    it('declares POST /api/auth/login', () => {
        expect(loginFlow.triggers).toEqual([{ type: 'http', method: 'POST', path: 'auth/login' }]);
    });

    it('verifies the password and answers a new session token', async () => {
        const { shop, login } = build();
        const customer = shop.addCustomer({ email: 'sam@example.com', passwordHash: 'hashed:correct horse' });

        const out = await login({ email: 'SAM@example.com', password: 'correct horse' });

        expect(out.status).toBeUndefined();
        expect(loginFlow.output.safeParse(out.response.result).success).toBe(true);
        expect(out.response.result.customer).toEqual({ _id: customer._id, email: 'sam@example.com', name: 'Sam' });
        expect(shop.sessions.docs).toHaveLength(1);
        expect(shop.sessions.docs[0]).toMatchObject({ customerId: customer._id, tokenHash: sha256(out.response.result.token) });
        expect(JSON.stringify(out)).not.toContain('hashed:');
    });

    it('answers 401 for a wrong password and for an unknown email, with the same message and the same work', async () => {
        const { shop, ports, login } = build();
        shop.addCustomer({ email: 'sam@example.com', passwordHash: 'hashed:correct horse' });

        const wrongPassword = await login({ email: 'sam@example.com', password: 'wrong horse' }).catch((e) => e);
        const unknownEmail = await login({ email: 'nobody@example.com', password: 'correct horse' }).catch((e) => e);

        expect(wrongPassword).toMatchObject({ status: 401, description: INVALID_CREDENTIALS });
        expect(unknownEmail).toMatchObject({ status: 401, description: INVALID_CREDENTIALS });
        expect(ports.passwords.verify).toHaveBeenCalledTimes(2);
        expect(ports.passwords.verify).toHaveBeenLastCalledWith('correct horse', null);
        expect(shop.sessions.docs).toHaveLength(0);
    });

    it('answers 400 when a field is missing', async () => {
        await expect(build().login({ email: 'sam@example.com' })).rejects.toMatchObject({ status: 400, description: expect.stringMatching(/password/) });
    });
});
