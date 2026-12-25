import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CheckoutSummary } from '@/components/organisms/checkout/CheckoutSummary';
import { cart, discountedCart, emptyCart, loaded } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';
import { flowStatusChanged } from '@/store/slices/flowsSlice';
import { discountApplied } from '@/store/slices/shopUiSlice';

const meta = {
  title: 'Organisms/Checkout/CheckoutSummary',
  component: CheckoutSummary,
  args: { cart: loaded(cart()) },
  parameters: { app: { route: '/checkout' } },
} satisfies Meta<typeof CheckoutSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Without a code, "Place order" raises `flows:checkout.place-order` with an empty detail. */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.queryByRole('button', { name: /Remove Green tea/ })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Place order' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'checkout.place-order', detail: {} }]);
  },
};

/** With a code applied the summary shows the discount, and the order is placed with the code. */
export const WithDiscount: Story = {
  args: { cart: loaded(discountedCart()) },
  parameters: { app: { route: '/checkout', store: [discountApplied('WELCOME10')] } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('Code WELCOME10 applied')).toBeInTheDocument();
    await expect(canvas.getByText('−$3.40')).toBeInTheDocument();
    await expect(canvas.getByText('$30.60')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Place order' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'checkout.place-order', detail: { discountCode: 'WELCOME10' } }]);
  },
};

/** A code entered at the checkout raises `flows:checkout.apply-discount`. */
export const EnterDiscount: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Discount code'), 'welcome10');
    await userEvent.click(canvas.getByRole('button', { name: 'Apply' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'checkout.apply-discount', detail: { code: 'welcome10' } }]);
  },
};

export const Placing: Story = {
  parameters: { app: { route: '/checkout', store: [flowStatusChanged({ event: 'checkout.place-order', flowId: 'checkout/place_order', runId: 'run-1', status: 'running', error: null })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Placing your order…/ })).toBeDisabled();
  },
};

export const EmptyCart: Story = {
  args: { cart: loaded(emptyCart()) },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('button', { name: 'Place order' })).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Continue shopping' })).toBeInTheDocument();
  },
};
