import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent } from 'storybook/test';
import { ProductDetails } from '@/components/organisms/catalogue/ProductDetails';
import { failed, loaded, loading, product } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';
import { flowStatusChanged } from '@/store/slices/flowsSlice';

const meta = {
  title: 'Organisms/Catalogue/ProductDetails',
  component: ProductDetails,
  args: { product: loaded(product()) },
  parameters: { app: { route: '/products/p1' } },
} satisfies Meta<typeof ProductDetails>;

export default meta;
type Story = StoryObj<typeof meta>;

/** "Add to cart" raises `flows:cart.add-item` with the chosen quantity; "View cart" raises `flows:cart.view`. */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('8 in stock')).toBeInTheDocument();
    await fireEvent.change(canvas.getByLabelText('Quantity'), { target: { value: '3' } });
    await userEvent.click(canvas.getByRole('button', { name: 'Add to cart' }));
    await userEvent.click(canvas.getByRole('button', { name: 'View cart' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([
      { name: 'cart.add-item', detail: { productId: 'p1', quantity: 3 } },
      { name: 'cart.view', detail: {} },
    ]);
  },
};

/** The quantity never leaves what the stock and the limit per line allow. */
export const QuantityIsClamped: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await fireEvent.change(canvas.getByLabelText('Quantity'), { target: { value: '99' } });
    await expect(canvas.getByLabelText('Quantity')).toHaveValue(8);
    await userEvent.click(canvas.getByRole('button', { name: 'Add to cart' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'cart.add-item', detail: { productId: 'p1', quantity: 8 } }]);
  },
};

export const OutOfStock: Story = {
  args: { product: loaded(product({ stock: 0, inStock: false })) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
    await expect(canvas.queryByLabelText('Quantity')).toBeNull();
  },
};

export const Adding: Story = {
  parameters: { app: { route: '/products/p1', store: [flowStatusChanged({ event: 'cart.add-item', flowId: 'cart/add_item', runId: 'run-1', status: 'running', error: null })] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Adding…/ })).toBeDisabled();
  },
};

/** "Back to the catalogue" raises `flows:catalogue.continue-shopping`. */
export const BackToCatalogue: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Back to the catalogue' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'catalogue.continue-shopping', detail: {} }]);
  },
};

export const Loading: Story = { args: { product: loading() } };
export const Failed: Story = { args: { product: failed() } };
