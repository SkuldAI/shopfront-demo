/** Plain data for stories and component tests. Dates are fixed so stories render the same every time. */
import type { Cart, CartLine, Customer, Order, OrderPage, OrderSummary, Product, ProductPage } from '@/types/shop';

export const customer = (overrides: Partial<Customer> = {}): Customer => ({
  _id: 'c1',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  ...overrides,
});

export const product = (overrides: Partial<Product> = {}): Product => ({
  _id: 'p1',
  sku: 'TEA-GREEN',
  name: 'Green tea',
  description: 'Loose-leaf sencha, 100 g.',
  category: 'tea',
  priceCents: 1250,
  currency: 'USD',
  stock: 8,
  inStock: true,
  ...overrides,
});

export const productPage = (items: Product[] = [product(), product({ _id: 'p2', sku: 'MUG-01', name: 'Stoneware mug', description: 'Holds 300 ml.', category: 'mugs', priceCents: 1800, stock: 0, inStock: false })]): ProductPage => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  pages: 1,
});

export const cartLine = (overrides: Partial<CartLine> = {}): CartLine => ({
  productId: 'p1',
  name: 'Green tea',
  unitPriceCents: 1250,
  quantity: 2,
  lineTotalCents: 2500,
  ...overrides,
});

export const cart = (overrides: Partial<Cart> = {}): Cart => ({
  items: [cartLine(), cartLine({ productId: 'p3', name: 'Tea strainer', unitPriceCents: 900, quantity: 1, lineTotalCents: 900 })],
  itemCount: 3,
  subtotalCents: 3400,
  currency: 'USD',
  ...overrides,
});

/** The cart as `GET cart?discountCode=WELCOME10` prices it: 10 % off the subtotal. */
export const discountedCart = (overrides: Partial<Cart> = {}): Cart => cart({
  discount: { code: 'WELCOME10', amountCents: 340 },
  discountedSubtotalCents: 3060,
  ...overrides,
});

export const emptyCart = (): Cart => ({ items: [], itemCount: 0, subtotalCents: 0, currency: 'USD' });

export const order = (overrides: Partial<Order> = {}): Order => ({
  _id: 'o1',
  status: 'paid',
  lines: [
    { ...cartLine(), available: true },
    { ...cartLine({ productId: 'p3', name: 'Tea strainer', unitPriceCents: 900, quantity: 1, lineTotalCents: 900 }), available: true },
  ],
  subtotalCents: 3400,
  shippingCents: 500,
  taxCents: 272,
  totalCents: 3832,
  discount: { code: 'WELCOME10', amountCents: 340 },
  currency: 'USD',
  paymentIntentId: 'pi_1',
  paidAt: '2030-01-10T12:05:00.000Z',
  createdAt: '2030-01-10T12:00:00.000Z',
  archivedAt: null,
  ...overrides,
});

export const orderSummary = (overrides: Partial<OrderSummary> = {}): OrderSummary => ({
  _id: 'o1',
  status: 'paid',
  lines: [cartLine()],
  subtotalCents: 2500,
  shippingCents: 500,
  taxCents: 200,
  totalCents: 3200,
  currency: 'USD',
  paymentIntentId: 'pi_1',
  paidAt: '2030-01-10T12:05:00.000Z',
  createdAt: '2030-01-10T12:00:00.000Z',
  archivedAt: null,
  ...overrides,
});

export const orderPage = (items: OrderSummary[] = [orderSummary(), orderSummary({ _id: 'o2', status: 'pending', totalCents: 1800, paidAt: null, createdAt: '2030-01-08T12:00:00.000Z' })]): OrderPage => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  pages: 1,
});

/** A read that answered, as a page hands it to an organism. */
export const loaded = <T,>(data: T) => ({ data, isLoading: false, isError: false, refetch: () => undefined });
export const loading = <T,>() => ({ data: undefined as T | undefined, isLoading: true, isError: false, refetch: () => undefined });
export const failed = <T,>() => ({ data: undefined as T | undefined, isLoading: false, isError: true, refetch: () => undefined });
