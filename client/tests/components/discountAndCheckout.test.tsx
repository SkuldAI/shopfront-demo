// @vitest-environment jsdom
/**
 * The discount code and the order, from the click to the server port: applying and removing a
 * code on the cart and at checkout, and placing the order with the code that is applied.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { CartView } from '@/components/organisms/cart/CartView';
import { DiscountCodeForm } from '@/components/organisms/cart/DiscountCodeForm';
import { CheckoutSummary } from '@/components/organisms/checkout/CheckoutSummary';
import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import { cart, discountedCart, emptyCart, failed, loaded, order } from '@/storybook/fixtures';
import type { Cart } from '@/types/shop';
import { serverError } from '../support/appFlows';
import { deferred } from '../support/fakePorts';
import { renderShop } from '../support/renderShop';

describe('DiscountCodeForm', () => {
  let view: ReturnType<typeof renderShop>;
  afterEach(() => view.stop());

  it('cart: applies the typed code through the cart preview, then shows it with a way to remove it', async () => {
    view = renderShop(<DiscountCodeForm scope="cart" />);
    const pending = deferred<unknown>();
    view.mocks.server.call.mockImplementation(() => pending.promise);
    const user = userEvent.setup();

    expect(screen.getByRole('button', { name: 'Apply' })).toHaveProperty('disabled', true); // nothing typed yet
    await user.type(screen.getByLabelText('Discount code'), ' welcome10 ');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(view.mocks.server.call).toHaveBeenCalledTimes(1));
    expect(view.mocks.server.call).toHaveBeenCalledWith('cart/get_cart', expect.objectContaining({ input: { discountCode: 'WELCOME10' } }));
    expect(view.statusOf('cart.apply-discount')).toMatchObject({ status: 'running', flowId: 'cart/apply_discount' });
    expect(await screen.findByRole('button', { name: /Applying…/ })).toHaveProperty('disabled', true);

    pending.resolve(discountedCart());
    expect(await screen.findByText('Code WELCOME10 applied')).toBeTruthy();
    expect(screen.queryByLabelText('Discount code')).toBeNull();
    expect(view.fakes.state().shopUi.discountCode).toBe('WELCOME10');
    expect(view.fakes.cached(queryKeys.cart.current('WELCOME10'))).toEqual(discountedCart());
    expect(view.statusOf('checkout.apply-discount')).toBeUndefined();
  });

  it('checkout: the same form raises the checkout event, so the step shows in the buying journey', async () => {
    view = renderShop(<DiscountCodeForm scope="checkout" />);
    view.mocks.server.call.mockResolvedValue(discountedCart());
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Discount code'), 'WELCOME10{Enter}');

    expect(await screen.findByText('Code WELCOME10 applied')).toBeTruthy();
    expect(view.statusOf('checkout.apply-discount')).toMatchObject({ status: 'done', flowId: 'checkout/apply_discount' });
    expect(view.statusOf('cart.apply-discount')).toBeUndefined();
    expect(view.mocks.server.call).toHaveBeenCalledWith('cart/get_cart', expect.objectContaining({ input: { discountCode: 'WELCOME10' } }));
  });

  it('removes the applied code: the field comes back empty and the cart is refreshed', async () => {
    view = renderShop(<DiscountCodeForm scope="cart" />);
    view.fakes.store.dispatch(discountApplied('WELCOME10'));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Remove' }));

    const field = await screen.findByLabelText('Discount code');
    expect(field).toHaveProperty('value', '');
    expect(view.fakes.state().shopUi.discountCode).toBeNull();
    expect(view.mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.cart.all);
    expect(view.mocks.toast.show).toHaveBeenCalledWith('discount.removed', 'info');
    expect(view.mocks.server.call).not.toHaveBeenCalled();
    expect(view.statusOf('cart.remove-discount')).toMatchObject({ status: 'done', flowId: 'cart/remove_discount' });
  });

  it('a code the server refuses: the customer is told why and can type another', async () => {
    view = renderShop(<DiscountCodeForm scope="cart" />);
    view.mocks.server.call.mockRejectedValue(serverError(400, 'discount_expired'));
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Discount code'), 'OLD');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(view.mocks.toast.show).toHaveBeenCalledWith('discount.errors.expired', 'error'));
    expect(view.fakes.state().shopUi.discountCode).toBeNull();
    await waitFor(() => expect(screen.getByLabelText('Discount code')).toHaveProperty('disabled', false));
    expect(screen.getByLabelText('Discount code')).toHaveProperty('value', 'OLD');
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('takes no more characters than the server allows', () => {
    view = renderShop(<DiscountCodeForm scope="cart" />);
    expect(screen.getByLabelText('Discount code').getAttribute('maxlength')).toBe('32');
  });
});

describe('CartView', () => {
  let view: ReturnType<typeof renderShop>;
  afterEach(() => view.stop());

  it('shows the lines and the discounted total', () => {
    view = renderShop(<CartView cart={loaded(discountedCart())} />);
    view.fakes.store.dispatch(discountApplied('WELCOME10'));

    expect(screen.getByText('3 items')).toBeTruthy();
    expect(screen.getByText('Green tea')).toBeTruthy();
    expect(screen.getByText('Tea strainer')).toBeTruthy();
    expect(screen.getByText('Discount (WELCOME10)')).toBeTruthy();
    expect(screen.getByText('−$3.40')).toBeTruthy();
    expect(screen.getByText('$30.60')).toBeTruthy();
  });

  it('removes a line on the server', async () => {
    view = renderShop(<CartView cart={loaded(cart())} />);
    view.mocks.server.call.mockResolvedValue(cart());
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Remove Tea strainer' }));

    await waitFor(() => expect(view.mocks.toast.show).toHaveBeenCalledWith('cart.removed', 'success'));
    expect(view.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(view.mocks.server.call).toHaveBeenCalledWith('cart/remove_item', expect.objectContaining({ input: { productId: 'p3' } }));
    expect(view.mocks.cache.invalidate).toHaveBeenCalledWith(queryKeys.cart.all);
  });

  it('goes to checkout', async () => {
    view = renderShop(<CartView cart={loaded(cart())} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Checkout' }));
    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/checkout'));
    expect(view.mocks.server.call).not.toHaveBeenCalled();
  });

  it('a cart that fails to load with a code applied still lets the customer remove the code', async () => {
    view = renderShop(<CartView cart={failed<Cart>()} />);
    view.fakes.store.dispatch(discountApplied('OLD'));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(view.fakes.state().shopUi.discountCode).toBeNull());
  });

  it('an empty cart offers the catalogue instead of checkout', async () => {
    view = renderShop(<CartView cart={loaded(emptyCart())} />);
    const user = userEvent.setup();

    expect(screen.getByText('Your cart is empty')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Checkout' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Continue shopping' }));
    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/'));
  });
});

describe('CheckoutSummary', () => {
  let view: ReturnType<typeof renderShop>;
  afterEach(() => view.stop());

  it('places the order with the applied discount code and opens the new order', async () => {
    view = renderShop(<CheckoutSummary cart={loaded(discountedCart())} />);
    view.fakes.store.dispatch(discountApplied('WELCOME10'));
    const pending = deferred<unknown>();
    view.mocks.server.call.mockImplementation(() => pending.promise);
    const user = userEvent.setup();

    expect(screen.getByText('Discount (WELCOME10)')).toBeTruthy();
    expect(screen.getByText('−$3.40')).toBeTruthy();
    expect(screen.getByText('$30.60')).toBeTruthy();
    expect(await screen.findByText('Code WELCOME10 applied')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Place order' }));

    await waitFor(() => expect(view.mocks.server.call).toHaveBeenCalledTimes(1));
    expect(view.mocks.server.call).toHaveBeenCalledWith('checkout/checkout', expect.objectContaining({ input: { discountCode: 'WELCOME10' } }));
    expect(await screen.findByRole('button', { name: /Placing your order…/ })).toHaveProperty('disabled', true);

    pending.resolve({ order: order({ _id: 'o7', status: 'pending' }) });
    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/orders/o7'));
    expect(view.mocks.toast.show).toHaveBeenCalledWith('checkout.placed', 'success');
    expect(view.fakes.state().shopUi.discountCode).toBeNull();
    expect(view.mocks.cache.invalidate.mock.calls).toEqual([[queryKeys.cart.all], [queryKeys.orders.all]]);
  });

  it('places the order without a code when none is applied', async () => {
    view = renderShop(<CheckoutSummary cart={loaded(cart())} />);
    view.mocks.server.call.mockResolvedValue({ order: order({ _id: 'o8' }) });
    const user = userEvent.setup();

    expect(screen.queryByText(/^Discount \(/)).toBeNull();
    expect(screen.getAllByText('$34.00')).toHaveLength(2); // subtotal and total: nothing taken off
    await user.click(screen.getByRole('button', { name: 'Place order' }));

    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/orders/o8'));
    expect(view.mocks.server.call).toHaveBeenCalledWith('checkout/checkout', expect.objectContaining({ input: {} }));
  });

  it('a code entered at checkout is previewed there and sent with the order', async () => {
    view = renderShop(<CheckoutSummary cart={loaded(cart())} />);
    view.mocks.server.call.mockResolvedValueOnce(discountedCart()).mockResolvedValueOnce({ order: order({ _id: 'o9' }) });
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Discount code'), 'welcome10');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Code WELCOME10 applied')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Place order' }));

    await waitFor(() => expect(view.mocks.nav.go).toHaveBeenCalledWith('/orders/o9'));
    expect(view.mocks.server.call.mock.calls.map(([flowId, options]) => [flowId, (options as { input: unknown }).input])).toEqual([
      ['cart/get_cart', { discountCode: 'WELCOME10' }],
      ['checkout/checkout', { discountCode: 'WELCOME10' }],
    ]);
  });

  it('stock that changed: the customer is told, stays on checkout, and the code stays applied', async () => {
    view = renderShop(<CheckoutSummary cart={loaded(discountedCart())} />);
    view.fakes.store.dispatch(discountApplied('WELCOME10'));
    view.mocks.server.call.mockRejectedValue(serverError(409));
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Place order' }));

    await waitFor(() => expect(view.mocks.toast.show).toHaveBeenCalledWith('checkout.errors.stockChanged', 'error'));
    expect(view.mocks.nav.go).not.toHaveBeenCalled();
    expect(view.fakes.state().shopUi.discountCode).toBe('WELCOME10');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Place order' })).toHaveProperty('disabled', false));
  });

  it('an empty cart cannot be checked out', () => {
    view = renderShop(<CheckoutSummary cart={loaded(emptyCart())} />);
    expect(screen.getByText('There is nothing to check out.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull();
  });
});
