# CLAUDE.md — client

The mandatory rules for this package are in **[AGENTS.md](./AGENTS.md)** (quick reference, read by
every agent) and **[ARCHITECTURE.md](./ARCHITECTURE.md)** (the full rules: UI flows, events, ports,
scoping, layers, the UI ratchet, Storybook, tokens). Recipes: [`../docs/recipes/`](../docs/recipes/).

**Read AGENTS.md and follow it strictly on every client change.** In short:

- **Atomic design is mandatory**: `atoms ← molecules ← organisms ← templates ← pages`; imports
  point down only. Every atom, molecule and organism has a story next to it.
- **Components emit, flows act**: organisms raise `flows:domain.verb` events with `useEmit`; UI
  flows (`src/flows/`) run actions (`src/actions/`) whose I/O is a port on `unsafe`.
- **No I/O in components**: no `fetch`, no `infra/*`, no API client. Reads go through a hook in
  `src/hooks/`; writes with steps are a UI flow.
- **Flows code is browser-free**: no `document`, `window`, storage, `fetch` or React in
  `actions/`, `lib/`, `flows/`.
- **Tokens only**: no hex colours, no inline `style`. Colours come from `src/tokens/tokens.json`
  (a neutral set, one light theme: replace the values with your brand, `npm run tokens`).
- **Conventions**: absolute `@/` imports, no barrel files, named exports (except pages),
  Tailwind + `cn()`, i18n for every string, logical properties for RTL.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on :8080 |
| `npm run build` | build to `dist/` |
| `npm run build:prod` | production build into `dist/` (the root `npm run build` copies it to `server/dist/spa`, what production serves) |
| `npm run lint` | eslint, including the layer boundaries. Must stay at 0 errors, 0 warnings |
| `npm run typecheck` | `tsc --noEmit` (app and tests) |
| `npm test` | vitest: units, the UI ratchet, every story, event contract, contrast. Offline |
| `npm run events` / `events:check` | generate / verify `src/events/events.gen.ts` |
| `npm run tokens` / `tokens:check` | generate / verify `src/tokens/tokens.gen.css` and `tailwind.gen.ts` |
| `npm run storybook` / `build-storybook` | Storybook dev server on :6006 / static build |
| `npm run size` | gzip budget of the UI-flows runtime chunk |
| `npm run build:mobile:dev` | web build with the native API host |
| `npm run cap:sync:android` | sync into the native project |

`npm run contracts` / `contracts:check` (server flows → `src/infra/contracts.gen.ts`) run from the
repo root or from `server/`. Mobile from the repo root: `npm run mobile -- android`.

## Where things are

```
src/
  components/atoms|molecules|organisms|templates/   see AGENTS.md (stories sit next to components)
  pages/            route handlers
  flows/            UI flows (triggers, input, action array, story tags): auth, catalogue, cart, checkout, orders
  actions/          UI actions: I/O only through `unsafe` ports; they import `@/lib/*` only
  infra/            ports, session, authFetch, apiClient, queryClient, env, appStorage, contracts.gen.ts
  triggers/         dom.ts (the dom trigger), FlowScope.tsx
  events/           events.gen.ts (generated), the typed emitter
  hooks/            useEmit, useFlowStatus, useFlowEvent, useAuth, the reads: useProducts, useProduct, useCart, useOrders, useOrder
  lib/              pure: flowErrors, isTransient, serverFlowError, queryKeys, storageKeys, storeActions, discount, money, config, utils
  store/            Redux Toolkit slices + typed hooks
  tokens/           tokens.json + generated css / tailwind extension
  storybook/        decorators, fakeApi, fixtures
  contexts/, providers/, i18n/, types/
.storybook/         Storybook config
scripts/            uiLayers.mjs (the layer table), tokens.mjs, size.mjs
tests/              architecture.test.ts (+ baseline), actions/, flows/, components/, stories/, tokens/, triggers/, contracts/, infra/, ...
```

## Gotchas

- `src/types/shop.ts` takes every shop type from the server contract (`contracts.gen.ts`). Do not
  write a response type by hand: change the server flow's `output` and run `npm run contracts`.
- The shop session (`src/infra/session.ts`) is the token `auth/login` / `auth/signup` return. It
  is stored through `appStorage`, sent as `Authorization: Bearer` by `authFetch` (so by the read
  hooks and by `unsafe.server.call` alike), started and ended by flows through `unsafe.session`.
- A page calls its read hook itself and passes the result to the organism as a `Loadable` prop:
  that is how a screen's Reads are traced. Keep the `api.get('<path>')` path a literal.
- An action that dispatches takes the creator from `@/lib/storeActions`, not from a slice.
- Dates arrive as ISO **strings**, not `Date` — the server JSON-serializes everything.
- Capacitor plugins must be `await import(...)`ed inside an `isMobile()` guard, so web builds never
  pull native shims in.
- `getApiBaseUrl()` (`src/infra/env.ts`) returns an absolute host on native (localhost means the
  device there) and an origin-relative `/api` on production web.
- The dom trigger is started once in `main.tsx`, outside React. Do not start it in a component.
- No flow is route-scoped (`ROUTE_SCOPED` is empty): the flows navigate between pages while they
  run. The runtime tests of scoping use the fixture flows in `tests/support/fixtureFlows.ts`. If
  you scope a flow that navigates, hold its scope in a layout route, not in the page it leaves.
- In stories and story tests `@/infra/apiClient` is replaced by `src/storybook/fakeApi.ts`.
