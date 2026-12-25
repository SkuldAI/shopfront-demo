import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { TotalsList } from '@/components/molecules/TotalsList';

const meta = {
  title: 'Molecules/TotalsList',
  component: TotalsList,
  args: { rows: [{ label: 'Subtotal', amount: '$25.00' }, { label: 'Total', amount: '$25.00', isTotal: true }] },
  decorators: [(Story) => <div className="max-w-xs"><Story /></div>],
} satisfies Meta<typeof TotalsList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};

export const WithDiscount: Story = {
  args: {
    rows: [
      { label: 'Subtotal', amount: '$25.00' },
      { label: 'Discount (WELCOME10)', amount: '−$2.50' },
      { label: 'Shipping', amount: '$5.00' },
      { label: 'Tax', amount: '$2.00' },
      { label: 'Total', amount: '$29.50', isTotal: true },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Discount (WELCOME10)')).toBeInTheDocument();
    await expect(canvas.getByText('$29.50')).toBeInTheDocument();
  },
};
