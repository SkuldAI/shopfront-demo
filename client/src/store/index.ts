import { configureStore, combineReducers, type Action } from '@reduxjs/toolkit';
import accountReducer from './slices/accountSlice';
import flowsReducer from './slices/flowsSlice';
import { resetApp } from './slices/resetApp';
import shopUiReducer from './slices/shopUiSlice';
import uiReducer from './slices/uiSlice';

const appReducer = combineReducers({
  account: accountReducer,
  ui: uiReducer,
  // The catalogue search and the applied discount code, written by the shop's UI flows.
  shopUi: shopUiReducer,
  // Status of every UI flow run, fed by the dom trigger (triggers/dom.ts).
  flows: flowsReducer,
});

// `resetApp` (slices/resetApp.ts) is dispatched on sign-out: every slice goes back to its initial state.
const rootReducer = (state: ReturnType<typeof appReducer> | undefined, action: Action) => {
  if (resetApp.match(action)) {
    // Preserve the chosen language across sign-out — it is a device preference, not user data.
    const language = state?.account.language;
    const next = appReducer(undefined, action);
    return language ? { ...next, account: { ...next.account, language } } : next;
  }

  return appReducer(state, action);
};

/** A fresh store. The app uses the `store` singleton below; tests build their own. */
export const createAppStore = () => configureStore({ reducer: rootReducer });

export const store = createAppStore();

export type AppStore = typeof store;
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
