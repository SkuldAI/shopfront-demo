/**
 * Event contract: the event NAME is the only thing components and flows share, so check it.
 *   • every event emitted anywhere in src/ has a flow with a dom trigger for it
 *   • a sample detail of every event passes that flow's `input` schema
 *   • events.gen.ts is up to date (the offline twin of `npm run events:check`)
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EVENT_NAME_RE } from '@skuldai/dom-trigger';
import { uiEventFlows, type UiEvents } from '@/events/events.gen';
import { EVENTS_FILE, byFlowId, collectEvents, generateEvents, renderEvents } from '../../../scripts/codegen/events';
import { addItemFlow, fixtureFlowModules, showAddedFlow } from '../support/fixtureFlows';

import { flowModules } from '../support/runtime';

const SRC = path.resolve(__dirname, '../../src');

interface FlowModule { triggers?: Array<{ type: string; event: string; concurrency?: string }>; input?: { safeParse(v: unknown): { success: boolean } } }
const flows = byFlowId(flowModules) as Record<string, FlowModule>;

/** One valid detail per event, as a component (commands) or a flow (facts) sends it. */
const SAMPLES: { [K in keyof UiEvents]: UiEvents[K] } = {
  'auth.sign-in': { email: 'ada@example.com', password: 'correct horse' },
  'auth.sign-out': {},
  'auth.sign-up': { email: 'ada@example.com', password: 'correct horse', name: 'Ada' },
  'cart.add-item': { productId: 'p1', quantity: 1 },
  'cart.apply-discount': { code: 'WELCOME10' },
  'cart.remove-discount': {},
  'cart.remove-item': { productId: 'p1' },
  'cart.view': {},
  'catalogue.buy-product': { productId: 'p1' },
  'catalogue.continue-shopping': {},
  'catalogue.open-product': { productId: 'p1' },
  'catalogue.search': { q: 'tea' },
  'checkout.apply-discount': { code: 'WELCOME10' },
  'checkout.place-order': { discountCode: 'WELCOME10' },
  'checkout.start': {},
  'orders.archive-order': { orderId: 'o1' },
  'orders.open-order': { orderId: 'o1' },
  'orders.unarchive-order': { orderId: 'o1' },
};

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.gen.ts') ? [full] : [];
  });
}

/** `emit('a.b', …)`, `unsafe.dom.emit('a.b', …)`, `emitOnDocument('a.b', …)` in the source. */
const EMIT = /\bemit(?:OnDocument)?\(\s*['"`]([^'"`]+)['"`]/g;

function emittedEvents(): Array<{ event: string; file: string }> {
  return sourceFiles(SRC).flatMap((file) => {
    const text = fs.readFileSync(file, 'utf8');
    return [...text.matchAll(EMIT)].map((m) => ({ event: m[1]!, file: path.relative(SRC, file) }));
  });
}

describe('event contract', () => {
  const emitted = emittedEvents();

  it('finds the emits in src/: every command an organism raises', () => {
    expect([...new Set(emitted.map((e) => e.event))].sort()).toEqual(['auth.sign-in', 'auth.sign-out', 'auth.sign-up', 'cart.add-item', 'cart.apply-discount', 'cart.remove-discount', 'cart.remove-item', 'cart.view',
      'catalogue.buy-product', 'catalogue.continue-shopping', 'catalogue.open-product', 'catalogue.search',
      'checkout.apply-discount', 'checkout.place-order', 'checkout.start', 'orders.archive-order', 'orders.open-order', 'orders.unarchive-order']);
    // Commands come from organisms only; no flow announces a fact yet.
    expect([...new Set(emitted.map((e) => e.file.split('/').slice(0, 2).join('/')))]).toEqual(['components/organisms']);
  });

  it('the scan sees every way to emit', () => {
    const found = (text: string) => [...text.matchAll(EMIT)].map((m) => m[1]);
    expect(found("emit('cart.add-item', { productId });")).toEqual(['cart.add-item']);
    expect(found("unsafe.dom.emit('cart.item-added', { productId });")).toEqual(['cart.item-added']);
    expect(found("emitOnDocument('app.start', {});")).toEqual(['app.start']);
    expect(found('emit(name, detail);')).toEqual([]);
  });

  it('every emitted event has a flow with a dom trigger for it', () => {
    const orphans = emitted.filter(({ event }) => !(event in uiEventFlows));
    expect(orphans).toEqual([]);
  });

  it('every event has a sample detail, and it passes the input schema of each flow that listens', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(Object.keys(uiEventFlows).sort());
    for (const [event, flowIds] of Object.entries<readonly string[]>(uiEventFlows)) {
      for (const flowId of flowIds) {
        const schema = flows[flowId]!.input;
        expect(schema, `${flowId} exports an input schema`).toBeDefined();
        expect(schema!.safeParse(SAMPLES[event as keyof UiEvents]).success, `${event} sample → ${flowId}`).toBe(true);
        expect(schema!.safeParse('not a detail').success, `${flowId} rejects a non-object`).toBe(false);
      }
    }
  });

  it('names are lowercase dotted domain.verb, and every dom trigger sets its concurrency explicitly', () => {
    for (const [flowId, mod] of Object.entries(flows)) {
      for (const trigger of mod.triggers ?? []) {
        expect(EVENT_NAME_RE.test(trigger.event), `${flowId}: ${trigger.event}`).toBe(true);
        expect(['drop', 'latest', 'queue', 'parallel'], `${flowId}: ${trigger.event} sets concurrency`).toContain(trigger.concurrency);
      }
    }
  });

  it('commands are dropped while running, reactions to facts take the latest', () => {
    const concurrency = Object.fromEntries(Object.values(flows).flatMap((m) => (m.triggers ?? []).map((t) => [t.event, t.concurrency])));
    // Every command is `drop` (a double click acts once), but for: a search and a discount
    // preview, where the newest input wins (`latest`), and removing cart lines or archiving and
    // restoring orders, where every click counts (`queue`).
    const others = {
      'catalogue.search': 'latest', 'cart.apply-discount': 'latest', 'checkout.apply-discount': 'latest', 'cart.remove-item': 'queue',
      'orders.archive-order': 'queue', 'orders.unarchive-order': 'queue',
    };
    expect(concurrency).toEqual({ ...Object.fromEntries(Object.keys(uiEventFlows).map((event) => [event, 'drop'])), ...others });
    expect(Object.keys(concurrency)).toHaveLength(18);
    // The fixture flows show the convention for a fact: its reaction takes the latest.
    expect([addItemFlow.triggers[0]!.concurrency, showAddedFlow.triggers[0]!.concurrency]).toEqual(['drop', 'latest']);
  });
});

describe('events codegen', () => {
  it('src/events/events.gen.ts is up to date (run `npm run events`)', () => {
    expect(fs.readFileSync(EVENTS_FILE, 'utf8')).toBe(generateEvents(flowModules));
  });

  it('is deterministic, with the do-not-edit header, UiEvents and the DocumentEventMap augmentation', () => {
    for (const modules of [flowModules, fixtureFlowModules]) {
      const text = generateEvents(modules);
      expect(generateEvents(modules)).toBe(text);
      expect(text.startsWith('// GENERATED FILE - DO NOT EDIT.')).toBe(true);
      expect(text).toContain('export interface UiEvents {');
      expect(text).toContain('interface DocumentEventMap extends DomEventMap<UiEvents> {}');
    }
  });

  it('types each event by the `input` of its flow and lists the flows that run for it', () => {
    const text = generateEvents(fixtureFlowModules);
    expect(text).toContain("  /** cart/add_item */\n  'cart.add-item': {\n    productId: string;\n    quantity: number;\n  };");
    expect(text).toContain("  /** cart/show_added */\n  'cart.item-added': {\n    productId: string;\n  };");
    expect(text).toContain("  'cart.add-item': ['cart/add_item'],\n  'cart.item-added': ['cart/show_added'],");
    expect(byFlowId(fixtureFlowModules)).toHaveProperty(['cart/add_item']);
  });

  it('a new trigger makes the file on disk stale', () => {
    const more = { ...flows, 'search/query': { triggers: [{ type: 'dom', event: 'search.query', concurrency: 'latest' }] } };
    const text = renderEvents(collectEvents(more));
    expect(text).not.toBe(fs.readFileSync(EVENTS_FILE, 'utf8'));
    expect(text).toContain("'search.query': unknown;");
  });

  it('refuses two flows that give one event different detail types', () => {
    const a = { triggers: [{ type: 'dom', event: 'x.y' }], input: showAddedFlow.input };
    const b = { triggers: [{ type: 'dom', event: 'x.y' }], input: addItemFlow.input };
    expect(() => collectEvents({ 'a/one': a, 'b/two': b })).toThrow(/different input schemas/);
    expect(collectEvents({ 'a/one': a, 'b/two': a })[0]!.flowIds).toEqual(['a/one', 'b/two']);
  });
});
