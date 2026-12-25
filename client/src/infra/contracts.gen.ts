// GENERATED FILE - DO NOT EDIT.
// Source: the `triggers`, `input` and `output` exports of server/src/flows/**.
// Regenerate with `npm run contracts`; `npm run contracts:check` fails when this file is stale.

/** Every server flow with an HTTP trigger: where it lives and what it takes and returns. */
export interface ServerFlows {
  'auth/login': {
    method: 'POST';
    path: 'auth/login';
    input: {
      email: string;
      password: string;
    };
    output: {
      token: string;
      expiresAt: string;
      customer: {
        _id: string;
        email: string;
        name: string | null;
      };
    };
  };
  'auth/signup': {
    method: 'POST';
    path: 'auth/signup';
    input: {
      email: string;
      password: string;
      name?: string;
    };
    output: {
      token: string;
      expiresAt: string;
      customer: {
        _id: string;
        email: string;
        name: string | null;
      };
    };
  };
  'cart/add_item': {
    method: 'POST';
    path: 'cart/items';
    input: {
      productId: string;
      quantity?: number;
    };
    output: {
      items: {
        productId: string;
        name: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }[];
      itemCount: number;
      subtotalCents: number;
      currency: string;
    };
  };
  'cart/get_cart': {
    method: 'GET';
    path: 'cart';
    input: {
      discountCode?: string;
    };
    output: {
      items: {
        productId: string;
        name: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }[];
      itemCount: number;
      subtotalCents: number;
      discount?: {
        code: string;
        amountCents: number;
      };
      discountedSubtotalCents?: number;
      currency: string;
    };
  };
  'cart/remove_item': {
    method: 'DELETE';
    path: 'cart/items/:productId';
    input: {
      productId: string;
    };
    output: {
      items: {
        productId: string;
        name: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }[];
      itemCount: number;
      subtotalCents: number;
      currency: string;
    };
  };
  'checkout/checkout': {
    method: 'POST';
    path: 'checkout';
    input: {
      discountCode?: string | null;
    };
    output: {
      order: {
        _id: string;
        status: "pending" | "paid" | "failed";
        lines: {
          productId: string;
          name: string;
          unitPriceCents: number;
          quantity: number;
          lineTotalCents: number;
        }[];
        subtotalCents: number;
        shippingCents: number;
        taxCents: number;
        totalCents: number;
        discount: {
          code: string;
          amountCents: number;
        } | null;
        currency: string;
        paymentIntentId: string | null;
        paidAt: string | null;
        createdAt: string;
      };
      payment: {
        intentId: string;
        clientSecret: string;
      };
    };
  };
  'health/get_health': {
    method: 'GET';
    path: 'health';
    input: unknown;
    output: unknown;
  };
  'orders/archive_order': {
    method: 'POST';
    path: 'orders/:id/archive';
    input: {
      id: string;
    };
    output: {
      _id: string;
      archivedAt: string;
    };
  };
  'orders/get_order': {
    method: 'GET';
    path: 'orders/:id';
    input: {
      id: string;
    };
    output: {
      _id: string;
      status: "pending" | "paid" | "failed";
      lines: {
        productId: string;
        name: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
        available: boolean;
      }[];
      subtotalCents: number;
      shippingCents: number;
      taxCents: number;
      totalCents: number;
      discount: {
        code: string;
        amountCents: number;
      } | null;
      currency: string;
      paymentIntentId: string | null;
      paidAt: string | null;
      createdAt: string;
      archivedAt: string | null;
    };
  };
  'orders/list_orders': {
    method: 'GET';
    path: 'orders';
    input: {
      page?: number;
      limit?: number;
      archived?: "true" | "false";
    };
    output: {
      items: {
        _id: string;
        status: "pending" | "paid" | "failed";
        lines: {
          productId: string;
          name: string;
          unitPriceCents: number;
          quantity: number;
          lineTotalCents: number;
        }[];
        subtotalCents: number;
        shippingCents: number;
        taxCents: number;
        totalCents: number;
        currency: string;
        paymentIntentId: string | null;
        paidAt: string | null;
        createdAt: string;
        archivedAt: string | null;
      }[];
      page: number;
      limit: number;
      total: number;
      pages: number;
    };
  };
  'orders/unarchive_order': {
    method: 'POST';
    path: 'orders/:id/unarchive';
    input: {
      id: string;
    };
    output: {
      _id: string;
      archivedAt: null;
    };
  };
  'payments/webhook': {
    method: 'POST';
    path: 'payments/webhook';
    input: {
      id: string;
      type: string;
      data: {
        paymentIntentId: string;
        failureReason?: string;
      };
    };
    output: {
      received: boolean;
      duplicate: boolean;
    };
  };
  'products/get_product': {
    method: 'GET';
    path: 'products/:id';
    input: {
      id: string;
    };
    output: {
      _id: string;
      sku: string;
      name: string;
      description: string;
      category: string;
      priceCents: number;
      currency: string;
      stock: number;
      inStock: boolean;
    };
  };
  'products/list_products': {
    method: 'GET';
    path: 'products';
    input: {
      q?: string;
      category?: string;
      page?: number;
      limit?: number;
    };
    output: {
      items: {
        _id: string;
        sku: string;
        name: string;
        description: string;
        category: string;
        priceCents: number;
        currency: string;
        stock: number;
        inStock: boolean;
      }[];
      page: number;
      limit: number;
      total: number;
      pages: number;
    };
  };
}

export type ServerFlowId = keyof ServerFlows;

/** Runtime twin of `ServerFlows`: the server port maps a flow id to its method and path with it. */
export const serverRoutes: { readonly [K in ServerFlowId]: { readonly method: ServerFlows[K]['method']; readonly path: ServerFlows[K]['path'] } } = {
  'auth/login': { method: 'POST', path: 'auth/login' },
  'auth/signup': { method: 'POST', path: 'auth/signup' },
  'cart/add_item': { method: 'POST', path: 'cart/items' },
  'cart/get_cart': { method: 'GET', path: 'cart' },
  'cart/remove_item': { method: 'DELETE', path: 'cart/items/:productId' },
  'checkout/checkout': { method: 'POST', path: 'checkout' },
  'health/get_health': { method: 'GET', path: 'health' },
  'orders/archive_order': { method: 'POST', path: 'orders/:id/archive' },
  'orders/get_order': { method: 'GET', path: 'orders/:id' },
  'orders/list_orders': { method: 'GET', path: 'orders' },
  'orders/unarchive_order': { method: 'POST', path: 'orders/:id/unarchive' },
  'payments/webhook': { method: 'POST', path: 'payments/webhook' },
  'products/get_product': { method: 'GET', path: 'products/:id' },
  'products/list_products': { method: 'GET', path: 'products' },
};
