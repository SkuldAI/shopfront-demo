/**
 * Documents the @skuldai/flows v4 behaviours this boilerplate depends on, using fake ports
 * and the real engine. No network, no database.
 */
import { Flows, SupportedHooks } from '@skuldai/flows';
import type { Action } from '@skuldai/flows';
import { getHoaMeta, innermostAction, withRetry, withTimeout } from '@skuldai/flows-hoa';
import { requireSession } from '@actions/auth/requireSession';
import type { Ports } from '@infra/unsafe';
import { asModels, fakeClock, fakeLog } from '../support/fakes';

const SESSION = { customerId: 'c'.repeat(24) };
const CUSTOMER = { _id: 'c'.repeat(24), email: 'ada@example.com', name: 'Ada', passwordHash: 'hashed:x' };
const hashing = { sha256: (value: string) => `sha:${value}` };

function fakePorts(overrides: Partial<Record<keyof Ports, unknown>> = {}) {
    return {
        log: fakeLog(),
        clock: { ...fakeClock(), sleep: jest.fn(async () => undefined) }, // sleep: lets withRetry skip its backoff
        ids: { uuid: jest.fn(() => 'id-1') },
        config: { port: jest.fn(() => 3000) },
        firebase: { verifyIdToken: jest.fn() },
        hashing,
        db: { readyState: jest.fn(() => 1) },
        models: { Account: {}, Product: {} },
        ...overrides,
    } as unknown as Ports;
}

describe('Flows v4 ports', () => {
    it('deep-freezes plain ports so actions cannot reassign them', () => {
        const ports = fakePorts();
        new Flows({ ports });

        expect(Object.isFrozen(ports)).toBe(true);
        expect(Object.isFrozen(ports.config)).toBe(true);
        expect(() => { (ports as any).log = null; }).toThrow(TypeError);
        expect(() => { (ports.models as any).Product = 1; }).toThrow(TypeError);
        expect(ports.log).toBeDefined();
    });

    it('gives each execute a fresh state object', async () => {
        const seen: object[] = [];
        const flows = new Flows({ ports: fakePorts() });
        flows.register('probe', [(data: any, unsafe: any) => {
            seen.push(unsafe.state);
            unsafe.state.touched = (unsafe.state.touched ?? 0) + 1;
            return { touched: unsafe.state.touched };
        }]);

        const a = await flows.execute('probe', {}, {});
        const b = await flows.execute('probe', {}, {});

        expect(seen[0]).not.toBe(seen[1]);
        expect(a).toMatchObject({ touched: 1 });
        expect(b).toMatchObject({ touched: 1 });
    });

    it('rejects a scope that contains a port key ("collides with a port")', async () => {
        const flows = new Flows({ ports: fakePorts() });
        flows.register('noop', [(d: any) => d]);

        await expect(flows.execute('noop', {}, { models: {} })).rejects.toThrow('collides with a port');
        await expect(flows.execute('noop', {}, { log: {} })).rejects.toThrow(/unsafe key "log" collides with a port/);
    });

    it('accepts {} and request-only scopes, which is why HttpTrigger gets {} in index.ts', async () => {
        const flows = new Flows({ ports: fakePorts() });
        const reqRes = { req: { url: '/x' }, res: {} };
        flows.register('noop', [(d: any, unsafe: any) => ({ ...d, hasReq: !!unsafe.req, hasLog: !!unsafe.log })]);

        await expect(flows.execute('noop', {}, {})).resolves.toMatchObject({ hasReq: false, hasLog: true });
        await expect(flows.execute('noop', {}, reqRes)).resolves.toMatchObject({ hasReq: true, hasLog: true });
    });
});

describe('higher-order actions around requireSession', () => {
    const sessionCheck = (ms: number, maxAttempts: number) => withRetry(withTimeout(requireSession as Action, { ms }), {
        maxAttempts, idempotent: true, backoffMs: 1, retryOn: (e: any) => e?.code === 'ETIMEOUT',
    });
    const models = (findOne: jest.Mock) => asModels({ Session: { findOne }, Customer: { findById: jest.fn().mockResolvedValue(CUSTOMER) } });

    it('keeps the wrapper chain readable: withRetry(withTimeout(requireSession))', () => {
        const step = sessionCheck(10, 2);
        expect(getHoaMeta(step)?.wrapper).toBe('withRetry');
        expect(getHoaMeta(getHoaMeta(step)!.inner[0])?.wrapper).toBe('withTimeout');
        expect(innermostAction(step)).toBe(requireSession);
    });

    it('reports ACTION_ATTEMPT events and retries when the models port is slower than the timeout', async () => {
        // Millisecond values so the test is quick.
        const step = sessionCheck(10, 2);
        const findOne = jest.fn(() => new Promise((resolve) => setTimeout(() => resolve(SESSION), 60)));
        const flows = new Flows({ ports: fakePorts({ models: models(findOne) }) });
        const attempts: any[] = [];
        flows.hook(SupportedHooks.ACTION_ATTEMPT, (ev) => attempts.push(ev));
        flows.register('slow', [step]);

        const error = await flows.execute('slow', { headers: { authorization: 'Bearer t' } }, {}).catch((e) => e);

        expect(error).toMatchObject({ code: 'ETIMEOUT', name: 'ActionTimeoutError' });
        expect(findOne).toHaveBeenCalledTimes(2);
        expect(attempts.map((a) => [a.wrapper, a.attempt, a.outcome])).toEqual([
            ['withTimeout', 1, 'timeout'],
            ['withRetry', 1, 'error'],
            ['withTimeout', 1, 'timeout'],
            ['withRetry', 2, 'error'],
        ]);
        expect(attempts.every((a) => a.flowName === 'slow' && typeof a.durationMs === 'number')).toBe(true);
    });

    it('does not retry an unknown session (401 is final)', async () => {
        const step = sessionCheck(50, 3);
        const findOne = jest.fn().mockResolvedValue(null);
        const flows = new Flows({ ports: fakePorts({ models: models(findOne) }) });
        flows.register('rejected', [step]);

        await expect(flows.execute('rejected', { headers: { authorization: 'Bearer t' } }, {})).rejects.toMatchObject({ status: 401 });
        expect(findOne).toHaveBeenCalledTimes(1);
    });

    it('puts the customer of the session on the data, without the password hash', async () => {
        const findOne = jest.fn().mockResolvedValue(SESSION);
        const flows = new Flows({ ports: fakePorts({ models: models(findOne) }) });
        flows.register('signed-in', [sessionCheck(50, 2)]);

        const out = await flows.execute('signed-in', { headers: { authorization: 'Bearer t' } }, {});

        expect(findOne).toHaveBeenCalledWith(expect.objectContaining({ tokenHash: 'sha:t' }));
        expect(out).toMatchObject({ customer: { _id: CUSTOMER._id, email: 'ada@example.com' } });
        expect(JSON.stringify(out)).not.toContain('passwordHash');
    });
});
