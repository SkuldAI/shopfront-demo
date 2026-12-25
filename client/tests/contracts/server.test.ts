/**
 * Server contract: UI flows reach the server only as `unsafe.server.call('<flowId>', …)`.
 *   • every flow id called anywhere in src/ exists in the generated contract
 *   • contracts.gen.ts is exactly what the generator produces from server/src/flows now
 *
 * The second check loads the server flow files (they value-import only actions, lib and npm
 * packages: no database). It needs the server's dependencies, so it is skipped, loudly, when
 * `server/node_modules` is missing; the server's own jest suite runs the same check.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { serverRoutes } from '@/infra/contracts.gen';
import { CONTRACTS_FILE, collectContracts, renderContracts } from '../../../scripts/codegen/contracts';

const SRC = path.resolve(__dirname, '../../src');
const SERVER = path.resolve(__dirname, '../../../server');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

/** `unsafe.server.call('<flowId>', …)` and a destructured `call('<domain>/<flow>', …)`. */
const CALL_ON_PORT = /\bserver\s*\.\s*call\(\s*['"`]([^'"`]+)['"`]/g;
const CALL_DESTRUCTURED = /(?<![.\w])call\(\s*['"`]([\w-]+\/[\w-]+)['"`]/g;

const calls = sourceFiles(SRC).flatMap((file) => {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(CALL_ON_PORT), ...text.matchAll(CALL_DESTRUCTURED)]
    .map((m) => ({ flowId: m[1]!, file: path.relative(SRC, file) }));
});

describe('server contract', () => {
  it('finds the server calls in src/: one server flow per action that talks to the server', () => {
    expect([...new Set(calls.map((c) => c.flowId))].sort()).toEqual([
      'auth/login', 'auth/signup', 'cart/add_item', 'cart/get_cart', 'cart/remove_item', 'checkout/checkout',
      'orders/archive_order', 'orders/unarchive_order', 'products/list_products',
    ]);
    expect(calls.map((c) => c.file).sort()).toEqual([
      'actions/auth/signInOnServer.ts', 'actions/auth/signUpOnServer.ts', 'actions/cart/addItemOnServer.ts', 'actions/cart/previewDiscountOnServer.ts',
      'actions/cart/removeItemOnServer.ts', 'actions/catalogue/searchProductsOnServer.ts', 'actions/checkout/placeOrderOnServer.ts',
      'actions/orders/archiveOrderOnServer.ts', 'actions/orders/unarchiveOrderOnServer.ts',
    ]);
  });

  it('every server flow but the health check is used by the client: called by a UI flow, read by a hook, or the payment webhook', () => {
    const READ_BY_HOOKS = ['cart/get_cart', 'orders/get_order', 'orders/list_orders', 'products/get_product', 'products/list_products'];
    const CALLED_BY_THE_PROVIDER = ['payments/webhook'];
    const used = new Set([...calls.map((c) => c.flowId), ...READ_BY_HOOKS, ...CALLED_BY_THE_PROVIDER]);
    expect(Object.keys(serverRoutes).filter((flowId) => !used.has(flowId))).toEqual(['health/get_health']);
    // The Firebase account routes left with the move to the shop session.
    expect(Object.keys(serverRoutes).filter((flowId) => flowId.startsWith('account/'))).toEqual([]);
  });

  it('the read hooks ask for literal paths that are GET routes of the contract', () => {
    const hooks = sourceFiles(path.join(SRC, 'hooks')).map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    const paths = [...hooks.matchAll(/api\.get<\w+>\(\s*(['`])([^'`]+)\1/g)].map((m) => m[2]!.replace(/\$\{[^}]+\}/g, ':id')).sort();
    expect(paths).toEqual(['cart', 'orders', 'orders/:id', 'products', 'products/:id']);
    const getRoutes = Object.values(serverRoutes).filter((route) => route.method === 'GET').map((route) => route.path as string);
    for (const read of paths) expect(getRoutes.filter((route) => route === read), read).toHaveLength(1);
  });

  it('the scan sees both call forms', () => {
    const found = (text: string) => [...text.matchAll(CALL_ON_PORT), ...text.matchAll(CALL_DESTRUCTURED)].map((m) => m[1]);
    expect(found("await unsafe.server.call('cart/add_item', { input });")).toEqual(['cart/add_item']);
    expect(found("const { call } = unsafe.server;\nawait call('orders/get_order', { input });")).toEqual(['orders/get_order']);
    expect(found("recall('cart/add_item'); functions.call('x');")).toEqual([]);
  });

  it('every server.call target exists in contracts.gen.ts', () => {
    expect(calls.filter(({ flowId }) => !(flowId in serverRoutes))).toEqual([]);
  });

  it('only actions call the server: never a component, a hook, a flow file or lib', () => {
    const layers = [...new Set(calls.map((c) => c.file.split('/')[0]))].sort();
    expect(layers.filter((layer) => layer !== 'actions')).toEqual([]);
  });

  it('every route has a method and a path without a leading slash or the /api prefix', () => {
    for (const [flowId, route] of Object.entries(serverRoutes)) {
      expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], flowId).toContain(route.method);
      expect(route.path, flowId).toMatch(/^(?!\/)(?!api\/)[\w:/-]+$/);
    }
  });
});

describe.skipIf(!fs.existsSync(path.join(SERVER, 'node_modules')))('contracts.gen.ts is up to date', () => {
  it('equals what `npm run contracts` generates from the server flows', () => {
    const modules = import.meta.glob('../../../server/src/flows/**/*.ts', { eager: true });
    const byId = Object.fromEntries(Object.entries(modules).map(([key, mod]) => [key.replace(/^.*\/server\/src\/flows\//, '').replace(/\.ts$/, ''), mod]));

    expect(Object.keys(byId)).toContain('cart/add_item');
    expect(fs.readFileSync(CONTRACTS_FILE, 'utf8')).toBe(renderContracts(collectContracts(byId)));
  });
});
