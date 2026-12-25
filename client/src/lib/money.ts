/** Pure money formatting. Amounts travel as integer cents with an ISO currency code. */

/** `1999`, `'USD'` → `$19.99` in the given locale. An unknown currency falls back to `19.99 XYZ`. */
export function formatMoney(cents: number, currency: string, locale = 'en'): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
