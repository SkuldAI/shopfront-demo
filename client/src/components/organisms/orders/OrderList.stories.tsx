import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { OrderList } from '@/components/organisms/orders/OrderList';
import { failed, loaded, loading, orderPage } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';

const meta = {
  title: 'Organisms/Orders/OrderList',
  component: OrderList,
  args: { orders: loaded(orderPage()) },
  parameters: { app: { route: '/orders' } },
} satisfies Meta<typeof OrderList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** "View" raises `flows:orders.open-order` with the id of the order. */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('Paid')).toBeInTheDocument();
    await expect(canvas.getByText('Awaiting payment')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'View the order of Jan 8, 2030' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'orders.open-order', detail: { orderId: 'o2' } }]);
  },
};

export const Empty: Story = {
  args: { orders: loaded(orderPage([])) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No orders yet')).toBeInTheDocument();
  },
};

export const Loading: Story = { args: { orders: loading() } };
export const Failed: Story = { args: { orders: failed() } };
