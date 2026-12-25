/**
 * Two UI flows that exist only for the tests. The app has no UI flow yet, and the runtime
 * (triggers/dom.ts, the events codegen, the contracts) still needs real flow modules to run:
 * these have the shape of flow files under src/flows (`triggers`, `input`, an action array) and
 * are keyed like an eager glob of that folder.
 *
 *   cart/add_item     command `cart.add-item` (drop): key → server flow cart/add_item → announce
 *   cart/show_added   fact `cart.item-added` (latest): toast
 */
import { z } from 'zod';
import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx } from '@/types/flow';

interface AddItem { detail: { productId: string; quantity: number }; runId?: string; idempotencyKey?: string }

function assignIdempotencyKey<T extends object>(data: T, unsafe: Pick<Unsafe, 'ids'>) {
  return { ...data, idempotencyKey: unsafe.ids.uuid() };
}

async function addOnServer(data: AddItem, unsafe: Pick<Unsafe, 'server'>, ctx?: Ctx) {
  const cart = await unsafe.server.call('cart/add_item', {
    input: data.detail, idempotencyKey: data.idempotencyKey, signal: signalOf(ctx), runId: data.runId,
  });
  return { ...data, cart };
}

function announceAdded(data: AddItem, unsafe: Pick<Unsafe, 'dom'>) {
  // The generated event map is empty while the app has no UI flow, hence the casts.
  unsafe.dom.emit('cart.item-added' as never, { productId: data.detail.productId } as never);
  return data;
}

function showAdded(data: { detail: { productId: string } }, unsafe: Pick<Unsafe, 'toast'>) {
  unsafe.toast.show('cart.added', 'success', { productId: data.detail.productId });
  return data;
}

export const addItemFlow = {
  triggers: [{ type: 'dom', event: 'cart.add-item', concurrency: 'drop' }],
  input: z.object({ productId: z.string().min(1), quantity: z.number().int().min(1) }),
  default: [assignIdempotencyKey, addOnServer, announceAdded],
};

export const showAddedFlow = {
  triggers: [{ type: 'dom', event: 'cart.item-added', concurrency: 'latest' }],
  input: z.object({ productId: z.string().min(1) }),
  default: [showAdded],
};

export const fixtureFlowModules: Record<string, unknown> = {
  '/src/flows/cart/add_item.ts': addItemFlow,
  '/src/flows/cart/show_added.ts': showAddedFlow,
};

/** The route scope the fixture flows live under. */
export const FIXTURE_SCOPE = 'cart/';
