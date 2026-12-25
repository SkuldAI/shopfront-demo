import { describe, expect, it } from 'vitest';
import { explainCheckoutFailure } from '@/actions/checkout/explainCheckoutFailure';
import { queryKeys } from '@/lib/queryKeys';
import { fakePorts } from '../../support/fakePorts';

const from = (code: string, message = 'boom') => ({ runId: 'run-1', fallbackFrom: { action: 'step', message, code } });

describe('actions/checkout/explainCheckoutFailure', () => {
  it.each([
    ['discount_invalid', 'discount.errors.invalid'],
    ['discount_not_yet_valid', 'discount.errors.notYetValid'],
    ['discount_expired', 'discount.errors.expired'],
    ['discount_exhausted', 'discount.errors.exhausted'],
    ['discount_min_subtotal', 'discount.errors.minSubtotal'],
    ['HTTP_409', 'checkout.errors.stockChanged'],
    ['HTTP_400', 'checkout.errors.emptyCart'],
    ['HTTP_401', 'auth.signInFirst'],
  ])('%s: tells the customer why (%s), without reporting an expected answer as a fault', (code, key) => {
    const { ports, mocks } = fakePorts();

    const out = explainCheckoutFailure(from(code), ports);

    expect(mocks.toast.show).toHaveBeenCalledTimes(1);
    expect(mocks.toast.show).toHaveBeenCalledWith(key, 'error');
    expect(mocks.monitor.captureError).not.toHaveBeenCalled();
    expect(mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.cart.all);
    expect(mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.orders.all);
    expect(out).toMatchObject({ runId: 'run-1', failed: code, $$: { done: true } });
  });

  it('an unexpected failure gets the generic message and is reported with its code and run id', () => {
    const { ports, mocks } = fakePorts();

    const out = explainCheckoutFailure(from('HTTP_500', 'database down'), ports);

    expect(mocks.toast.show).toHaveBeenCalledWith('checkout.errors.failed', 'error');
    expect(mocks.monitor.captureError).toHaveBeenCalledTimes(1);
    const [error, context] = mocks.monitor.captureError.mock.calls[0] as unknown as [Error, Record<string, unknown>];
    expect(error.message).toBe('database down');
    expect(context).toEqual({ flow: 'checkout/place_order', code: 'HTTP_500', runId: 'run-1' });
    expect(out).toMatchObject({ failed: 'HTTP_500', $$: { done: true } });
  });

  it('ends the flow even when the failure carries no detail', () => {
    const { ports, mocks } = fakePorts();

    const out = explainCheckoutFailure({}, ports);

    expect(out).toEqual({ failed: 'error', $$: { done: true } });
    expect(mocks.toast.show).toHaveBeenCalledWith('checkout.errors.failed', 'error');
    expect((mocks.monitor.captureError.mock.calls[0] as unknown as [Error])[0].message).toBe('checkout failed');
  });
});
