import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Customer } from '@/types/shop';

/**
 * Auth/session state that many parts of the tree read synchronously.
 *
 * Server DATA lives in react-query, not here: this slice holds only what react-query is a poor
 * fit for: the current auth phase, and the signed-in customer the shell renders. The session
 * token itself never enters the store: it stays in `infra/session.ts`.
 */
interface AccountState {
  status: 'initializing' | 'authenticated' | 'anonymous';
  customer: Customer | null;
  language: string;
}

const initialState: AccountState = {
  status: 'initializing',
  customer: null,
  language: 'en',
};

const accountSlice = createSlice({
  name: 'account',
  initialState,
  reducers: {
    setAuthenticated(state, action: PayloadAction<Customer>) {
      state.status = 'authenticated';
      state.customer = action.payload;
    },
    setAnonymous(state) {
      state.status = 'anonymous';
      state.customer = null;
    },
    setLanguage(state, action: PayloadAction<string>) {
      state.language = action.payload;
    },
  },
  selectors: {
    selectAuthStatus: (state) => state.status,
    selectCustomer: (state) => state.customer,
  },
});

export const { setAuthenticated, setAnonymous, setLanguage } = accountSlice.actions;
export const { selectAuthStatus, selectCustomer } = accountSlice.selectors;

export default accountSlice.reducer;
