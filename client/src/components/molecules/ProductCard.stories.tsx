import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { ProductCard } from '@/components/molecules/ProductCard';
import { product } from '@/storybook/fixtures';

const meta = {
  title: 'Molecules/ProductCard',
  component: ProductCard,
  args: { product: product(), onOpen: fn(), onBuy: fn() },
  decorators: [(Story) => <div className="max-w-xs"><Story /></div>],
} satisfies Meta<typeof ProductCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InStock: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText('$12.50')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Details of Green tea' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Buy Green tea' }));
    await expect(args.onOpen).toHaveBeenCalledWith(product());
    await expect(args.onBuy).toHaveBeenCalledWith(product());
  },
};

export const OutOfStock: Story = {
  args: { product: product({ stock: 0, inStock: false }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Out of stock')).toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: 'Buy Green tea' })).toBeNull();
  },
};
