import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

/**
 * What the shop's UI flows are in the middle of. Server data (products, the cart, orders) lives
 * in react-query; this slice only holds the two choices the customer made that decide WHICH
 * query is read: the catalogue search text and the discount code applied to the cart.
 */
interface ShopUiState {
  /** The search the catalogue shows; the empty string is the whole catalogue. */
  catalogueQuery: string;
  /** The discount code the server accepted for the cart, upper-case; `null` without one. */
  discountCode: string | null;
}

const initialState: ShopUiState = { catalogueQuery: '', discountCode: null };

const shopUiSlice = createSlice({
  name: 'shopUi',
  initialState,
  reducers: {
    catalogueSearched(state, action: PayloadAction<string>) {
      state.catalogueQuery = action.payload;
    },
    discountApplied(state, action: PayloadAction<string>) {
      state.discountCode = action.payload;
    },
    discountCleared(state) {
      state.discountCode = null;
    },
  },
  selectors: {
    selectCatalogueQuery: (state) => state.catalogueQuery,
    selectDiscountCode: (state) => state.discountCode,
  },
});

export const { catalogueSearched, discountApplied, discountCleared } = shopUiSlice.actions;
export const { selectCatalogueQuery, selectDiscountCode } = shopUiSlice.selectors;

export default shopUiSlice.reducer;
