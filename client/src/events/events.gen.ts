// GENERATED FILE - DO NOT EDIT.
// Source: the dom `triggers` and `input` exports of client/src/flows/**.
// Regenerate with `npm run events`; `npm run events:check` fails when this file is stale.

import type { DomEventMap } from '@skuldai/dom-trigger';

/** Every UI event a flow listens to: name (without the `flows:` prefix) → detail. */
export interface UiEvents {
  /** auth/sign_in */
  'auth.sign-in': {
    email: string;
    password: string;
  };
  /** auth/sign_out */
  'auth.sign-out': Record<string, never>;
  /** auth/sign_up */
  'auth.sign-up': {
    email: string;
    password: string;
    name?: string;
  };
  /** cart/add_item */
  'cart.add-item': {
    productId: string;
    quantity: number;
  };
  /** cart/apply_discount */
  'cart.apply-discount': {
    code: string;
  };
  /** cart/remove_discount */
  'cart.remove-discount': Record<string, never>;
  /** cart/remove_item */
  'cart.remove-item': {
    productId: string;
  };
  /** cart/view_cart */
  'cart.view': Record<string, never>;
  /** catalogue/buy_product */
  'catalogue.buy-product': {
    productId: string;
  };
  /** catalogue/continue_shopping */
  'catalogue.continue-shopping': Record<string, never>;
  /** catalogue/open_product */
  'catalogue.open-product': {
    productId: string;
  };
  /** catalogue/search */
  'catalogue.search': {
    q: string;
  };
  /** checkout/apply_discount */
  'checkout.apply-discount': {
    code: string;
  };
  /** checkout/place_order */
  'checkout.place-order': {
    discountCode?: string;
  };
  /** checkout/go_to_checkout */
  'checkout.start': Record<string, never>;
  /** orders/archive_order */
  'orders.archive-order': {
    orderId: string;
  };
  /** orders/open_order */
  'orders.open-order': {
    orderId: string;
  };
  /** orders/unarchive_order */
  'orders.unarchive-order': {
    orderId: string;
  };
}

export type UiEventName = keyof UiEvents;

/** Which flows run for an event. */
export const uiEventFlows: { readonly [K in UiEventName]: readonly string[] } = {
  'auth.sign-in': ['auth/sign_in'],
  'auth.sign-out': ['auth/sign_out'],
  'auth.sign-up': ['auth/sign_up'],
  'cart.add-item': ['cart/add_item'],
  'cart.apply-discount': ['cart/apply_discount'],
  'cart.remove-discount': ['cart/remove_discount'],
  'cart.remove-item': ['cart/remove_item'],
  'cart.view': ['cart/view_cart'],
  'catalogue.buy-product': ['catalogue/buy_product'],
  'catalogue.continue-shopping': ['catalogue/continue_shopping'],
  'catalogue.open-product': ['catalogue/open_product'],
  'catalogue.search': ['catalogue/search'],
  'checkout.apply-discount': ['checkout/apply_discount'],
  'checkout.place-order': ['checkout/place_order'],
  'checkout.start': ['checkout/go_to_checkout'],
  'orders.archive-order': ['orders/archive_order'],
  'orders.open-order': ['orders/open_order'],
  'orders.unarchive-order': ['orders/unarchive_order'],
};

// Types `document.addEventListener('flows:<domain>.<verb>', (e) => e.detail)`: one `flows:<name>` entry per event.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface DocumentEventMap extends DomEventMap<UiEvents> {}
}
