import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { LoadState } from '@/components/molecules/LoadState';

const meta = {
  title: 'Molecules/LoadState',
  component: LoadState,
  args: { isLoading: false, isError: false, onRetry: fn(), children: <p>Three products</p> },
} satisfies Meta<typeof LoadState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Three products')).toBeInTheDocument();
  },
};

export const Loading: Story = {
  args: { isLoading: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toBeInTheDocument();
    await expect(canvas.queryByText('Three products')).toBeNull();
  },
};

export const Failed: Story = {
  args: { isError: true },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByText('Three products')).toBeNull();
  },
};
