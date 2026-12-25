import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { OrderList } from '@/components/organisms/orders/OrderList';
import { failed, loaded, loading, orderPage, orderSummary } from '@/storybook/fixtures';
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

/** "Archive" raises `flows:orders.archive-order`; the link leads to the archived orders. */
export const Archive: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole('link', { name: 'Archived orders' })).toHaveAttribute('href', '/orders?archived=true');
    await userEvent.click(canvas.getByRole('button', { name: 'Archive the order of Jan 10, 2030' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'orders.archive-order', detail: { orderId: 'o1' } }]);
  },
};

/** The archived orders: "Restore" raises `flows:orders.unarchive-order`; the link leads back. */
export const Archived: Story = {
  args: { archived: true, orders: loaded(orderPage([orderSummary({ _id: 'o3', archivedAt: '2030-01-11T09:00:00.000Z' })])) },
  parameters: { app: { route: '/orders?archived=true' } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole('link', { name: 'Back to your orders' })).toHaveAttribute('href', '/orders');
    await expect(canvas.queryByRole('button', { name: /^Archive/ })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Restore the order of Jan 10, 2030' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'orders.unarchive-order', detail: { orderId: 'o3' } }]);
  },
};

export const EmptyArchived: Story = {
  args: { archived: true, orders: loaded(orderPage([])) },
  parameters: { app: { route: '/orders?archived=true' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No archived orders')).toBeInTheDocument();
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
