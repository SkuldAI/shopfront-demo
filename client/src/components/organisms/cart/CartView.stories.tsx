import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CartView } from '@/components/organisms/cart/CartView';
import { cart, discountedCart, emptyCart, failed, loaded, loading } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';
import { discountApplied } from '@/store/slices/shopUiSlice';

const meta = {
  title: 'Organisms/Cart/CartView',
  component: CartView,
  args: { cart: loaded(cart()) },
  parameters: { app: { route: '/cart' } },
} satisfies Meta<typeof CartView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Removing a line raises `flows:cart.remove-item`; "Checkout" raises `flows:checkout.start`. */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('3 items')).toBeInTheDocument();
    await expect(canvas.getAllByText('$34.00')).toHaveLength(2);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove Tea strainer' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Checkout' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([
      { name: 'cart.remove-item', detail: { productId: 'p3' } },
      { name: 'checkout.start', detail: {} },
    ]);
  },
};

/** With a code applied the totals show the discount and the discounted subtotal. */
export const WithDiscount: Story = {
  args: { cart: loaded(discountedCart()) },
  parameters: { app: { route: '/cart', store: [discountApplied('WELCOME10')] } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('Discount (WELCOME10)')).toBeInTheDocument();
    await expect(canvas.getByText('−$3.40')).toBeInTheDocument();
    await expect(canvas.getByText('$30.60')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Remove' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'cart.remove-discount', detail: {} }]);
  },
};

/** Applying a code from the cart raises `flows:cart.apply-discount`. */
export const ApplyDiscount: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Discount code'), 'welcome10');
    await userEvent.click(canvas.getByRole('button', { name: 'Apply' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'cart.apply-discount', detail: { code: 'welcome10' } }]);
  },
};

/** The empty cart offers the way back: `flows:catalogue.continue-shopping`. */
export const Empty: Story = {
  args: { cart: loaded(emptyCart()) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Continue shopping' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'catalogue.continue-shopping', detail: {} }]);
  },
};

export const Loading: Story = { args: { cart: loading() } };

/** A failed read with a code applied still lets the customer take the code off. */
export const FailedWithCode: Story = {
  args: { cart: failed() },
  parameters: { app: { route: '/cart', store: [discountApplied('OLDCODE')] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Code OLDCODE applied')).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  },
};
