import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Button } from '@/components/atoms/button';
import { Toaster, toast } from '@/components/atoms/sonner';

const meta = {
  title: 'Atoms/Sonner',
  component: Toaster,
  render: (args) => (
    <div className="flex flex-wrap gap-3">
      <Button variant="outline" onClick={() => toast('Added to cart')}>Show toast</Button>
      <Button variant="outline" onClick={() => toast.success('Order placed')}>Success</Button>
      <Button variant="outline" onClick={() => toast.error('Could not place the order', { description: 'The server did not answer.' })}>Error</Button>
      <Toaster {...args} />
    </div>
  ),
} satisfies Meta<typeof Toaster>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Show toast' }));
    await expect(await within(canvasElement.ownerDocument.body).findByText('Added to cart')).toBeInTheDocument();
  },
};
