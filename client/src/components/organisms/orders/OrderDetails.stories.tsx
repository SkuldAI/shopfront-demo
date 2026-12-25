import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { OrderDetails } from '@/components/organisms/orders/OrderDetails';
import { failed, loaded, loading, order } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';

const meta = {
  title: 'Organisms/Orders/OrderDetails',
  component: OrderDetails,
  args: { order: loaded(order()) },
  parameters: { app: { route: '/orders/o1' } },
} satisfies Meta<typeof OrderDetails>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A paid order shows the discount code that was redeemed for it, in the text and in the totals. */
export const PaidWithDiscount: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('Paid')).toBeInTheDocument();
    await expect(canvas.getByText('Discount code WELCOME10 took $3.40 off this order.')).toBeInTheDocument();
    await expect(canvas.getByText('Discount (WELCOME10)')).toBeInTheDocument();
    await expect(canvas.getByText('$38.32')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Continue shopping' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'catalogue.continue-shopping', detail: {} }]);
  },
};

export const PendingWithoutDiscount: Story = {
  args: { order: loaded(order({ status: 'pending', paidAt: null, discount: null, totalCents: 4172 })) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Awaiting payment')).toBeInTheDocument();
    await expect(canvas.queryByText(/Discount/)).toBeNull();
  },
};

export const Failed: Story = {
  args: { order: loaded(order({ status: 'failed', paidAt: null })) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Payment failed')).toBeInTheDocument();
  },
};

export const Loading: Story = { args: { order: loading() } };
export const NotLoaded: Story = { args: { order: failed() } };
