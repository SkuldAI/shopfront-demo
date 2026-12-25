/**
 * In-memory stand-ins for the shop's Mongoose models. They implement only the queries and update
 * operators the shop flows use (equality, $gt/$gte/$lt/$ne/$in/$regex, dotted array paths; $set with the
 * positional `items.$.x`, $inc, $push, $pull, $setOnInsert, upsert), so a flow test can assert
 * on what is stored instead of on mock call shapes. Ids are 24-hex strings.
 */
import { Readable } from 'node:stream';
import { Flows } from '@skuldai/flows';
import type { Action } from '@skuldai/flows';
import { sha256 } from '@infra/hashing';
import { NOW, asModels, fakePorts, fakeReq } from './fakes';

type Doc = Record<string, any>;

const isOperatorObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
    && Object.keys(value).some((key) => key.startsWith('$'));

/** Every value at a dotted path; arrays on the way are flattened (Mongo's `items.productId`). */
function valuesAt(doc: unknown, path: string[]): unknown[] {
    if (path.length === 0) return [doc];
    if (Array.isArray(doc)) return doc.flatMap((item) => valuesAt(item, path));
    if (!doc || typeof doc !== 'object') return [undefined];
    return valuesAt((doc as Doc)[path[0]!], path.slice(1));
}

function matchesValue(value: unknown, condition: unknown): boolean {
    if (!isOperatorObject(condition)) return String(value ?? null) === String(condition ?? null);
    return Object.entries(condition).every(([op, arg]) => {
        switch (op) {
            case '$gt': return (value as any) > (arg as any);
            case '$gte': return (value as any) >= (arg as any);
            case '$lt': return (value as any) < (arg as any);
            case '$ne': return String(value ?? null) !== String(arg ?? null);
            case '$in': return (arg as unknown[]).map(String).includes(String(value));
            case '$regex': return typeof value === 'string' && new RegExp(arg as string, (condition.$options as string) ?? '').test(value);
            case '$options': return true;
            default: throw new Error(`shopFakes: unsupported operator ${op}`);
        }
    });
}

export function matches(doc: Doc, filter: Doc = {}): boolean {
    return Object.entries(filter).every(([key, condition]) => valuesAt(doc, key.split('.')).some((v) => matchesValue(v, condition)));
}

function applyUpdate(doc: Doc, update: Doc, filter: Doc, inserting: boolean) {
    for (const [op, fields] of Object.entries(update)) {
        for (const [key, value] of Object.entries(fields as Doc)) {
            if (op === '$setOnInsert') { if (inserting) doc[key] = structuredClone(value); continue; }
            if (op === '$inc') { doc[key] = (doc[key] ?? 0) + value; continue; }
            if (op === '$push') { doc[key] = [...(doc[key] ?? []), structuredClone(value)]; continue; }
            if (op === '$pull') { doc[key] = (doc[key] ?? []).filter((item: Doc) => !matches(item, value)); continue; }
            if (op !== '$set') throw new Error(`shopFakes: unsupported update ${op}`);
            if (key.includes('.$.')) {
                const [array, field] = key.split('.$.') as [string, string];
                const conditions = Object.entries(filter).filter(([k]) => k.startsWith(`${array}.`));
                const item = (doc[array] as Doc[]).find((el) => conditions.every(([k, c]) => matches(el, { [k.slice(array.length + 1)]: c })));
                if (item) item[field] = value;
            } else {
                doc[key] = structuredClone(value);
            }
        }
    }
    doc.updatedAt = NOW;
}

/** A chainable `find()` result: `.sort().skip().limit()` then await. */
function query(rows: Doc[]) {
    let result = rows.map((row) => structuredClone(row));
    const chain = {
        sort(spec: Record<string, 1 | -1>) {
            const [[field, direction]] = Object.entries(spec) as [[string, number]];
            result = [...result].sort((a, b) => (a[field] > b[field] ? direction : a[field] < b[field] ? -direction : 0));
            return chain;
        },
        skip(n: number) { result = result.slice(n); return chain; },
        limit(n: number) { result = result.slice(0, n); return chain; },
        then<T>(resolve: (rows: Doc[]) => T, reject?: (e: unknown) => T) { return Promise.resolve(result).then(resolve, reject); },
    };
    return chain;
}

let nextId = 1;
export const newId = () => (nextId++).toString(16).padStart(24, '0');

const duplicateKey = () => Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });

export function fakeCollection(defaults: Doc = {}, unique: string[] = []) {
    const docs: Doc[] = [];
    const find = (filter: Doc) => docs.find((doc) => matches(doc, filter));
    const insert = (fields: Doc) => {
        if (unique.some((key) => docs.some((doc) => fields[key] !== undefined && String(doc[key]) === String(fields[key])))) throw duplicateKey();
        const doc = { _id: newId(), ...structuredClone(defaults), createdAt: NOW, updatedAt: NOW, ...structuredClone(fields) };
        docs.push(doc);
        return doc;
    };
    const upsert = (filter: Doc, update: Doc) => {
        const seed = Object.fromEntries(Object.entries(filter).filter(([key, value]) => !key.includes('.') && !isOperatorObject(value)));
        const doc = insert(seed);
        applyUpdate(doc, update, filter, true);
        return doc;
    };

    const model = {
        base: { isValidObjectId: (id: unknown) => /^[a-f0-9]{24}$/i.test(String(id)) },
        findOne: jest.fn(async (filter: Doc) => structuredClone(find(filter) ?? null)),
        findById: jest.fn(async (id: unknown) => structuredClone(find({ _id: id }) ?? null)),
        find: jest.fn((filter: Doc = {}) => query(docs.filter((doc) => matches(doc, filter)))),
        countDocuments: jest.fn(async (filter: Doc = {}) => docs.filter((doc) => matches(doc, filter)).length),
        create: jest.fn(async (fields: Doc) => structuredClone(insert(fields))),
        updateOne: jest.fn(async (filter: Doc, update: Doc, options: { upsert?: boolean } = {}) => {
            const doc = find(filter);
            if (!doc) {
                if (options.upsert) upsert(filter, update);
                return { matchedCount: 0, modifiedCount: 0, upsertedCount: options.upsert ? 1 : 0 };
            }
            const before = JSON.stringify({ ...doc, updatedAt: null });
            applyUpdate(doc, update, filter, false);
            return { matchedCount: 1, modifiedCount: before === JSON.stringify({ ...doc, updatedAt: null }) ? 0 : 1, upsertedCount: 0 };
        }),
        findOneAndUpdate: jest.fn(async (filter: Doc, update: Doc, options: { upsert?: boolean; new?: boolean } = {}) => {
            const doc = find(filter);
            if (!doc) {
                const created = options.upsert ? upsert(filter, update) : null;
                return options.new && created ? structuredClone(created) : null;
            }
            const before = structuredClone(doc);
            applyUpdate(doc, update, filter, false);
            return structuredClone(options.new ? doc : before);
        }),
    };
    return { docs, model };
}

/** All seven shop collections plus helpers to seed them. */
export function fakeShop() {
    const customers = fakeCollection({ name: null }, ['email']);
    const sessions = fakeCollection({}, ['tokenHash']);
    const products = fakeCollection({ description: '', currency: 'USD', active: true });
    const carts = fakeCollection({ items: [] }, ['customerId']);
    const orders = fakeCollection({ status: 'pending', currency: 'USD', paymentIntentId: null, paidAt: null, failureReason: null });
    const paymentEvents = fakeCollection({ processedAt: null });
    const discounts = fakeCollection({}, ['code']);

    const models = asModels({
        Customer: customers.model,
        Session: sessions.model,
        Product: products.model,
        Cart: carts.model,
        Order: orders.model,
        PaymentEvent: paymentEvents.model,
        Discount: discounts.model,
    });

    let skus = 0;
    const addProduct = (fields: Doc = {}) => products.docs[products.docs.push({
        _id: newId(), sku: `SKU-${++skus}`, name: 'Ceramic mug', description: '', category: 'kitchen',
        priceCents: 1800, currency: 'USD', stock: 10, active: true, createdAt: NOW, updatedAt: NOW, ...fields,
    }) - 1]!;

    const addCustomer = (fields: Doc = {}) => customers.docs[customers.docs.push({
        _id: newId(), email: 'sam@example.com', name: 'Sam', passwordHash: 'hashed:correct horse', createdAt: NOW, updatedAt: NOW, ...fields,
    }) - 1]!;

    /** A usable code by default: active, no window, no minimum, no cap. */
    const addDiscount = (fields: Doc = {}) => discounts.docs[discounts.docs.push({
        _id: newId(), code: 'WELCOME10', type: 'percent', value: 10, minSubtotalCents: 0, startsAt: null, expiresAt: null,
        active: true, maxRedemptions: null, redemptions: 0, createdAt: NOW, updatedAt: NOW, ...fields,
    }) - 1]!;

    /** A live session for `customer`; returns the `Authorization` header value. */
    const signIn = (customer: Doc, expiresAt = new Date(NOW.getTime() + 60_000)) => {
        const token = `session-${customer._id}`;
        sessions.docs.push({ _id: newId(), customerId: customer._id, tokenHash: sha256(token), expiresAt, createdAt: NOW });
        return `Bearer ${token}`;
    };

    return { models, customers, sessions, products, carts, orders, paymentEvents, discounts, addProduct, addCustomer, addDiscount, signIn };
}

interface Request { params?: Record<string, string>; query?: Record<string, string>; headers?: Record<string, unknown>; body?: unknown; raw?: string }

/** Registers the given flow files on a Flows instance with fake ports (and the shop's models). */
export function shopFlows(shop: ReturnType<typeof fakeShop>, files: Record<string, unknown>, overrides: Parameters<typeof fakePorts>[0] = {}) {
    const ports = fakePorts({ models: shop.models, ...overrides });
    const flows = new Flows({ ports });
    for (const [name, actions] of Object.entries(files)) flows.register(name, actions as Action[]);
    const run = (name: string, { params = {}, query = {}, headers = {}, body, raw }: Request = {}) => flows.execute(
        name,
        { params, query, headers } as Record<string, unknown>,
        { req: raw !== undefined ? Readable.from([Buffer.from(raw)]) : fakeReq(body) },
    ) as Promise<any>;
    return { ports, run };
}
