import { buildPorts } from '@infra/ports';

describe('buildPorts', () => {
    it('builds every port without a database', () => {
        const ports = buildPorts();
        expect(Object.keys(ports).sort()).toEqual(['clock', 'config', 'db', 'firebase', 'hashing', 'idempotency', 'ids', 'log', 'models', 'passwords', 'payments']);
        expect(typeof ports.log.warn).toBe('function');
        expect(typeof ports.clock.date).toBe('function');
        expect(typeof ports.firebase.verifyIdToken).toBe('function');
        expect(typeof ports.config.port).toBe('function');
    });

    it('reports readyState 0 (disconnected)', () => {
        expect(buildPorts().db.readyState()).toBe(0);
    });

    it('compiles the Account model and no Note model', () => {
        const { models } = buildPorts();
        expect(models.Account.modelName).toBe('Account');
        expect(models.Note).toBeUndefined();
    });

    it('compiles the shop models', () => {
        const { models } = buildPorts();
        expect(['Customer', 'Session', 'Product', 'Cart', 'Order', 'PaymentEvent', 'Discount'].map((name) => models[name]!.modelName))
            .toEqual(['Customer', 'Session', 'Product', 'Cart', 'Order', 'PaymentEvent', 'Discount']);
    });

    it('issues distinct base64url session tokens of 32 bytes', () => {
        const { ids } = buildPorts();
        const token = ids.token();
        expect(token).toMatch(/^[\w-]{43}$/);
        expect(ids.token()).not.toBe(token);
    });

    it('can be built twice without an OverwriteModelError and reuses the models', () => {
        const first = buildPorts();
        expect(() => buildPorts()).not.toThrow();
        expect(buildPorts().models.Account).toBe(first.models.Account);
        expect(buildPorts().models.Product).toBe(first.models.Product);
    });

    it('generates distinct uuids and a real clock', () => {
        const { ids, clock } = buildPorts();
        expect(ids.uuid()).not.toBe(ids.uuid());
        expect(clock.date()).toBeInstanceOf(Date);
    });
});
