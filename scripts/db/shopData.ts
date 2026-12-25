/**
 * The shop's sample data: the catalogue and the discount codes. `npm run seed` (seed.ts) upserts
 * them into MongoDB; `npm run screens:capture` (scripts/screens/shop-harness.ts) loads the same
 * rows into its in-memory shop. Data only: importing this file does nothing.
 */

/** Shop catalogue. Prices in integer cents. Upserted by sku, so a re-run never resets stock. */
export const PRODUCTS = [
  { sku: 'BAG-TOTE-01', name: 'Canvas tote bag', category: 'bags', priceCents: 2400, stock: 40, description: 'Heavy cotton canvas, long handles, inside pocket.' },
  { sku: 'KIT-MUG-01', name: 'Ceramic mug', category: 'kitchen', priceCents: 1800, stock: 25, description: 'Stoneware, 350 ml, dishwasher safe.' },
  { sku: 'KIT-MUG-02', name: 'Enamel camping mug', category: 'kitchen', priceCents: 1500, stock: 12, description: 'Light steel enamel mug for the trail.' },
  { sku: 'KIT-NAP-01', name: 'Linen napkin set', category: 'kitchen', priceCents: 2200, stock: 8, description: 'Four washed-linen napkins.' },
  { sku: 'APP-SOCK-01', name: 'Cotton crew socks', category: 'apparel', priceCents: 1200, stock: 60, description: 'Two pairs, ribbed cuff.' },
  { sku: 'APP-HAT-01', name: 'Wool beanie', category: 'apparel', priceCents: 2600, stock: 0, description: 'Merino blend, one size.' },
  { sku: 'STA-NOTE-01', name: 'Dot grid notebook', category: 'stationery', priceCents: 1400, stock: 30, description: 'A5, 192 pages, lay-flat binding.' },
  { sku: 'STA-MARK-01', name: 'Brass bookmark', category: 'stationery', priceCents: 900, stock: 15, description: 'Solid brass, engraved leaf.' },
];

/**
 * Discount codes. Upserted by code with $setOnInsert, so a re-run never resets redemptions or an
 * edited code. WELCOME10: 10 % off from $20. SAVE5: $5 off from $30, 500 uses. SUMMER25 is
 * already over, for trying the `discount_expired` answer.
 */
export const DISCOUNTS = [
  { code: 'WELCOME10', type: 'percent', value: 10, minSubtotalCents: 2000, startsAt: null, expiresAt: null, maxRedemptions: null },
  { code: 'SAVE5', type: 'fixed', value: 500, minSubtotalCents: 3000, startsAt: null, expiresAt: null, maxRedemptions: 500 },
  { code: 'SUMMER25', type: 'percent', value: 25, minSubtotalCents: 0, startsAt: new Date('2025-06-01T00:00:00Z'), expiresAt: new Date('2025-09-01T00:00:00Z'), maxRedemptions: null },
];
