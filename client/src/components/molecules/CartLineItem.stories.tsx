import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { CartLineItem } from '@/components/molecules/CartLineItem';
import { cartLine } from '@/storybook/fixtures';

const meta = {
  title: 'Molecules/CartLineItem',
  component: CartLineItem,
  args: { line: cartLine(), currency: 'USD' },
  decorators: [(Story) => <ul className="max-w-md divide-y"><Story /></ul>],
} satisfies Meta<typeof CartLineItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ReadOnly: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('2 × $12.50')).toBeInTheDocument();
    await expect(canvas.getByText('$25.00')).toBeInTheDocument();
    await expect(canvas.queryByRole('button')).toBeNull();
  },
};

export const Removable: Story = {
  args: { onRemove: fn() },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Remove Green tea' }));
    await expect(args.onRemove).toHaveBeenCalledWith(cartLine());
  },
};

export const Busy: Story = {
  args: { onRemove: fn(), isBusy: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Remove Green tea' })).toBeDisabled();
  },
};

export const WithNote: Story = { args: { note: 'No longer sold' } };
