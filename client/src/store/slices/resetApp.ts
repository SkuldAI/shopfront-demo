import { createAction } from '@reduxjs/toolkit';

/**
 * Dispatched on sign-out. The root reducer (store/index.ts) resets every slice to its initial
 * state, so no previous customer's data can leak into the next session: clearing slices one by
 * one is how that kind of leak happens. It lives here, not in store/index.ts, so a UI action
 * can dispatch it (actions import slice action creators, never the store itself).
 */
export const resetApp = createAction('RESET_APP');
