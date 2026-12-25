import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { ProductList } from '@/components/organisms/catalogue/ProductList';
import { failed, loaded, loading, productPage } from '@/storybook/fixtures';
import { capturedFlowEvents } from '@/storybook/flowEvents';

const meta = {
  title: 'Organisms/Catalogue/ProductList',
  component: ProductList,
  args: { query: '', products: loaded(productPage()) },
} satisfies Meta<typeof ProductList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** "Details" and "Buy" raise their COMMANDS with the id of the product. */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('Stoneware mug')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Details of Stoneware mug' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Buy Green tea' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([
      { name: 'catalogue.open-product', detail: { productId: 'p2' } },
      { name: 'catalogue.buy-product', detail: { productId: 'p1' } },
    ]);
  },
};

/** The search form raises `flows:catalogue.search` with the trimmed text. */
export const Search: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search products' }), ' tea ');
    await userEvent.click(canvas.getByRole('button', { name: 'Search' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'catalogue.search', detail: { q: 'tea' } }]);
  },
};

/** A search without results; "Clear" searches for the empty text again. */
export const NoResults: Story = {
  args: { query: 'kettle', products: loaded(productPage([])) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText('No products match "kettle"')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Clear' }));
    await expect(capturedFlowEvents(canvasElement)).toEqual([{ name: 'catalogue.search', detail: { q: '' } }]);
  },
};

export const Loading: Story = { args: { products: loading() } };
export const Failed: Story = { args: { products: failed() } };
