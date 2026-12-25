# Client Architecture

The client is a React app in which **what happens is a flow**. Components render and raise events;
UI flows (the same engine as the server, [`@skuldai/flows`](https://www.npmjs.com/package/@skuldai/flows)
v4, browser entry `@skuldai/flows/core`) react to those events, talk to the server through typed
ports and update the store and the query cache.

Pinned versions (exact, see `package.json`): `@skuldai/flows` `4.0.0`,
`@skuldai/dom-trigger` `0.2.0`, `@skuldai/flows-hoa` `0.2.0`.

> [!CAUTION]
> The rules in this file are STRICT. `npm test` (the UI ratchet) and `npm run lint` (the layer
> boundaries) enforce most of them: see [Enforcement](#11-enforcement-the-ui-ratchet). The quick
> reference for agents is [AGENTS.md](./AGENTS.md).

## 1. The model in one screen

The shop UI has eighteen UI flows (`src/flows/`: auth, catalogue, cart, checkout, orders) and their
actions (`src/actions/`). The examples in this file use an "add to cart" button to show the shape:
the real flow is `src/flows/cart/add_item.ts`; the snippets here are shortened and also show a fact
(`cart.item-added`), which the app does not announce. Two fixture flows with that fact run in the
runtime tests (`tests/support/fixtureFlows.ts`).

```
ProductList ── flows:cart.add-item ──▶ document ──▶ DomTrigger ──▶ cart/add_item (UI flow)
 (organism, useEmit)                           validates `detail`       │ unsafe.server.call('cart/add_item')
                                               with the flow's `input`  ▼
     ▲                                                  POST /api/cart/items (server flow)
     │ useFlowStatus('cart.add-item')                                   │
     └──────────── store.flows ◀── onStatus ◀── DomTrigger ◀────────────┘
                                                                        │ unsafe.dom.emit('cart.item-added')
                                                                        ▼
                                           flows:cart.item-added ──▶ cart/show_added (UI flow)
```

- A **component** knows an event name and its detail. It does not know which flow runs, and it
  never calls the server.
- A **UI flow** is an array of **actions**, exactly as on the server. The array IS the pipeline.
- A **UI action** is `(data, unsafe, ctx) => data`. Everything outside it (store, cache, server,
  DOM, navigation, toasts, clock) is a **port** on `unsafe`.
- The **dom trigger** decides WHEN a flow runs (a `flows:*` event reached the document) and writes
  each run's status to the store.
- The server still does all auth and validation. A UI flow is UX only.

## 2. `src/` layout

| Folder | Holds | May import (value imports) |
|---|---|---|
| `components/atoms/` | Primitives: props, callbacks, tokens. shadcn/ui lives here. | atoms, `lib/utils`, UI libraries |
| `components/molecules/` | Compositions of atoms, local UI state, callbacks up. | atoms, molecules |
| `components/organisms/<feature>/` | Feature sections: `useEmit` for domain events, store selectors, read queries through `hooks/`. | molecules, atoms, `hooks/`, `store/`, `lib/` |
| `components/templates/` | Layout only: slots and structure. | organisms and below, `providers/` |
| `pages/` | Route handlers: route params, flow scoping, choose a template. | templates and below, `triggers/FlowScope`, `hooks/` |
| `flows/<domain>/` | UI flows: `triggers`, `input`, the action array, a FLOW MAP header. | `@/actions/*`, `@/lib/*`, `zod`, `@skuldai/flows-hoa` |
| `actions/<domain>/` | UI actions, one per file. | `@/lib/*`, `@/store/slices/*` (action creators) |
| `lib/` | Pure functions and constants. | `@/lib/*`, small pure packages (`clsx`, `tailwind-merge`) |
| `infra/` | Everything with side effects: the ports, `authFetch`, `apiClient`, `queryClient`, `env`, `appStorage`, `contracts.gen.ts`. | anything except components, pages, flows, actions, hooks |
| `triggers/` | `dom.ts` (start/stop the dom trigger, status → store) and `FlowScope.tsx`. | `infra/`, `store/`, `lib/` |
| `events/` | `events.gen.ts` (generated event map) and the typed emitter. | `@skuldai/dom-trigger` |
| `hooks/` | `useEmit`, `useFlowEvent`, `useFlowStatus`, the TanStack Query hooks, `useAuth`. | `events/`, `store/`, `infra/apiClient`, `lib/`, `contexts/` |
| `store/` | Redux Toolkit slices: `flows` (run status), `account`, `shopUi` (search text, applied discount code), `ui`. | `lib/` |
| `tokens/` | `tokens.json` and the generated `tokens.gen.css`, `tailwind.gen.ts`. | nothing |
| `storybook/` | Story support: decorators, the in-memory API fake, fixtures. | `store/`, `contexts/`, `i18n/`, never `infra/` |
| `providers/`, `contexts/`, `i18n/`, `types/` | Auth session, native setup, translations, shared types. | |

`import type` is always allowed, from anywhere: it is erased at build time. That is how an action
names its ports: `import type { Unsafe } from '@/infra/unsafe'`.

## 3. UI flows (`src/flows/`)

A flow file has the same shape as a server flow. An example (a write the server makes safe to
repeat with an idempotency key):

```ts
/** FLOW MAP header: the event, concurrency, detail, and an ACTIONS list that matches the array. */
export const triggers = [{ type: 'dom', event: 'order.place', concurrency: 'drop' }];

export const input = z.object({                       // validates event.detail at the trigger
  discountCode: z.string().trim().max(40).optional(),
});

export default [
  assignIdempotencyKey,                               // one key for every attempt of this run
  showPending,                                        // store: the busy state of the summary
  withFallback(
    withRetry(withTimeout(placeOrderOnServer as Action, { ms: 8000 }), {
      maxAttempts: 3, idempotent: 'via-key', backoffMs: 1000, factor: 2, maxBackoffMs: 4000, jitter: false, retryOn: isTransient,
    }),
    rollbackAndExplain as Action,                     // returns `$$: { done: true }`: the flow ends here
    { fallbackOn: isNotAbort },
  ),
  showPlaced,                                         // cache, toast, on to the order page
  withGuard((data) => data.placed === true, announcePlaced as Action),   // emit flows:order.placed
];
```

- The file path is the flow id: `flows/cart/add_item.ts` → `cart/add_item`.
- `main.tsx` registers every flow from `import.meta.glob('./flows/**/*.ts', { eager: true })`.
- The first action receives `{ event, detail, runId, source: { flowId, route } }`. `detail` is the
  parsed output of `input`.
- **`input` is the gate.** A detail that fails it never starts the flow: the run's status is
  `invalid` and the monitor port is told.
- Data is `structuredClone`d between actions (`new Flows({ ports, clone: 'structured' })`), so
  `undefined` and `Date` survive. Keep it serializable: no DOM nodes, no functions.
- **Concurrency** is per (flow, event): `drop` (default: a double click is ignored), `latest`
  (the previous run is aborted), `queue`, `parallel`.
- **Abort is not failure.** Every run has an `AbortSignal` (`ctx.signal`). A run is cancelled by
  `latest`, by leaving its route scope, and by `stop()`. Its status is `cancelled`, no fallback
  runs (`fallbackOn: isNotAbort`), and whatever it still returns is ignored. Pass `ctx.signal` to
  the server port so the request really stops.
- **A fallback ends the flow with `$$: { done: true }`.** `rollbackAndExplain` takes the optimistic
  state back, tells the user and returns it, so the success steps do not run. The run's status is
  then `done`, not `error`: the failure was handled.
- **HOAs in the array only.** `withRetry` needs `idempotent` and `retryOn` (`isTransient` from
  `lib/`). Retry a write only behind an idempotency key (`idempotent: 'via-key'`), and only when
  the server flow honours it (`withIdempotency`): it then replays the stored result for a repeated
  key, so a retry never writes twice. No shop server flow takes a key yet.
- Never put `init` in a flow's path segments: the framework concatenates flows whose name contains
  `init` into one boot flow.

## 4. UI actions (`src/actions/`)

- One action per file, a named function declaration, a verb: `showPending`, `addItemOnServer`.
- It value-imports only `@/lib/*`. A store action comes from `@/lib/storeActions` (plain creators kept equal to the slices by `tests/lib/shop.test.ts`), not from `@/store/slices/*`: the layer table allows the slice import, Skuld's FLOW-002 does not. No React, no
  `document`, `window`, `localStorage`, `sessionStorage`, `navigator`, `fetch` (rule UIF-001).
  That is why actions and flows run in plain Node in the tests.
- It declares the smallest ports it uses: `unsafe: Pick<Unsafe, 'server' | 'store'>`.
- It returns a new object: `return { ...data, saved }`.
- User-visible text is an i18n KEY passed to `unsafe.toast.show(key)`, never a string.

## 5. Events

Events are the contract between components and flows.

- The DOM event type is `flows:` + the name. A name is `domain.verb`: lowercase segments separated
  by dots (`cart.add-item`).
- **Commands** are in the present tense and ask for something: `cart.add-item`. Components emit
  commands.
- **Facts** are in the past tense and say what happened: `cart.item-added`. Flows announce facts
  through the `dom` port (`unsafe.dom.emit`); another flow may have a trigger for a fact
  (to show a confirmation, say), and an organism may listen with
  `useFlowEvent`.
- **The event map is generated.** `npm run events` reads every flow's dom `triggers` and `input`
  and writes `src/events/events.gen.ts`: the `UiEvents` interface (name → detail), `uiEventFlows`
  (name → flow ids) and the `DocumentEventMap` augmentation (`DomEventMap<UiEvents>`).
  `npm run events:check` and a test fail when the file is stale. Never edit it by hand.
- How to emit, by layer:

| Who | How |
|---|---|
| organism | `const emit = useEmit(rootRef); emit('cart.add-item', detail)`: dispatched on the organism's root element, bubbles to the document. Returns `true` when a flow handled it. |
| flow (action) | `unsafe.dom.emit('cart.item-added', { productId })`: dispatched on the document. |
| atom, molecule, template | Never. They raise callbacks; the organism above emits. |

- An emitted event without a flow is an error (UI-005). A dom trigger nobody emits is a warning
  (UI-006): document an outside source in the flow's FLOW MAP with a line
  `EXTERNAL: <event>  <who dispatches it>`.

## 6. Ports (`src/infra/`)

`buildPorts()` is called once in `main.tsx`; `new Flows({ ports })` deep-freezes the result. The
contract is `infra/unsafe.ts` (types only).

| Port | What it gives actions | Built from |
|---|---|---|
| `store` | `dispatch(action)`, `select(selector)` | the Redux store |
| `cache` | `invalidate(key)`, `set(key, value \| updater)`, `clear()` | the TanStack `QueryClient` |
| `server` | `call(flowId, { input, idempotencyKey?, signal?, runId? })` | `authFetch` + `contracts.gen.ts` |
| `session` | `start(session)`, `end()` | `infra/session.ts`: the shop session token, which `authFetch` sends as `Authorization: Bearer` |
| `dom` | `emit(event, detail)` | dom-trigger's `createDomPort` |
| `nav` | `go(path)`, `back()` | `router.navigate` |
| `toast` | `show(i18nKey, tone?, params?)` | sonner + i18n |
| `clock` | `now()`, `sleep(ms, signal?)` | timers |
| `ids` | `uuid()` | `crypto.randomUUID` |
| `log` | `debug/info/warn/error(message, meta?)` | console |
| `monitor` | `captureError(error, context?)`: a console stub, the place for an error tracker | console |

Adding a port: type it in `infra/unsafe.ts`, build it in `infra/ports.ts`, add a fake to
`tests/support/fakePorts.ts`. Ports are read-only. Per-run mutable values go on `unsafe.state`.

**Focus and scrolling are not a port.** A flow cannot know when React has rendered an element, so
it never looks for one (and never waits or polls for one). It records WHAT should get focus in
the store, and the component that renders the element does it in an effect after render, then
clears the request. For example: a flow dispatches `revealRequested(id)` to a slice, the list
organism passes `reveal` to the card with that id, the card focuses itself in `useEffect` and the
list dispatches `revealCleared(id)`. A request the loaded list cannot honour (the item is not in
it once no fetch is running) is cleared too, so it cannot take the focus later.

### The server port and the contracts

`npm run contracts` (repo root) turns the server flows' `triggers` and zod `input` / `output`
exports into `src/infra/contracts.gen.ts`: the `ServerFlows` type and the `serverRoutes` table.

```ts
const cart = await unsafe.server.call('cart/remove_item', {
  input: { productId },              // typed by the server flow's `input`; `:productId` of the route is taken from it
  idempotencyKey: data.idempotencyKey,   // optional: sent as Idempotency-Key
  signal: ctx.signal,
  runId: data.runId,                 // sent as X-Flow-Trace, so server logs match the UI run
});                                  // typed by the server flow's `output`
```

- The flow id is the server file path; method and path come from the generated table.
- ONE `input` object: route parameters are filled from it, the rest is the body (the query string
  for a GET).
- A non-2xx answer (or a network failure) throws `ServerFlowError { status, code, message,
  retriable }`. `code` is the server's `code` when the body has one (`EIDEMPOTENCY_CONFLICT`),
  else `HTTP_<status>` or `NETWORK`.
- `retriable` is true for a network failure, 5xx, 408, 425, 429 and `EIDEMPOTENCY_IN_PROGRESS`.
  `isTransient` (the `retryOn` of UI flows) reads it, and also retries the timeout of `withTimeout`.
- `contracts:check` and `tests/contracts/server.test.ts` fail when the file is stale.
- Take client types from the contract (`ServerFlows['cart/get_cart']['output']`), so a client
  type cannot drift from the server's `output`.

Reads that are not part of a flow (lists, details) use TanStack Query hooks in `src/hooks/`,
which call `infra/apiClient`. Flows update that cache through the `cache` port. One-step writes
may stay mutation hooks; a write with steps is a flow.

## 7. Run status: the `flows` slice

The dom trigger reports every run; `triggers/dom.ts` writes it to the store:

```ts
state.flows.byEvent['cart.add-item'] = { status, runId, flowId, error }
// status: 'running' | 'done' | 'error' | 'cancelled' | 'invalid'   ('dropped' is ignored)
```

An organism reads it with `useFlowStatus('cart.add-item')` → `{ status, isPending, error, runId }`.
A flow never sets a "loading" flag. Feature state that a flow is in the middle of (the saves in
flight) lives in its own slice (written through the `store` port); server data lives in
TanStack Query, never mirrored into Redux.

## 8. Scoping: which flows are live

- The trigger is started **once**, in `main.tsx`, outside React, so StrictMode's double mount
  cannot abort running flows. `import.meta.hot.dispose(runtime.stop)` keeps HMR clean.
- Flows whose id starts with a prefix in `ROUTE_SCOPED` (`triggers/dom.ts`, empty: the shop's flows navigate between pages, so none is scoped) are
  registered as **scoped** (`registerModules(modules, { registerFlows: true, scoped })`, dom-trigger
  0.2). They listen only while a page holds the scope:

```tsx
// pages/CartSection.tsx (an example): the layout route of every /cart… route
export default function CartSection() {
  return <FlowScope prefix="cart/"><Outlet /></FlowScope>;   // useEffect(() => trigger.scope(prefix), [prefix])
}
```

- Scopes are reference-counted and the release is idempotent, so StrictMode's mount → unmount →
  mount is safe. The last release removes the listeners and aborts the running and queued runs of
  those flows (status `cancelled`).
- **Hold the scope as wide as the flow travels.** A flow that navigates from one page to another
  while it is still running (place the order, then go to the order page) would be aborted if the
  scope were held by the first page alone: that navigation releases it. Hold the scope in the
  layout route both pages share. A flow that stays on one page can be scoped by that page.
- A flow outside every `ROUTE_SCOPED` prefix listens from start to stop.
- Pages declare which flows are live. Organisms never do.

## 9. Atomic layers

| Layer | Is | May | May not |
|---|---|---|---|
| **atoms** | props, callbacks, tokens | render, forward refs, variants | store, queries, hooks/, events, upward imports |
| **molecules** | compose atoms | local UI state, callbacks up, i18n | store, queries, hooks/, events, organisms |
| **organisms** | feature sections | `useEmit` for domain events, store selectors, read queries via `hooks/`, navigation | `fetch`, `apiClient`, `infra/*`, `server.call`, running flows |
| **templates** | layout only | slots, structure, compose organisms | events, store, navigation |
| **pages** | route handlers | route params, flow scoping, choose a template | heavy markup, direct I/O |

Dependencies point down only: `pages > templates > organisms > molecules > atoms`. A file may
import its own layer. When unsure, classify UP (organism over molecule).

## 10. Storybook

`npm run storybook` (dev, port 6006) and `npm run build-storybook` (static build into
`storybook-static/`, ignored by git). Storybook 10 on the Vite builder.

- **Every atom, molecule and organism has a story** next to it: `button.stories.tsx`,
  `SignInForm.stories.tsx` (UI-008).
- **Stories never reach the real server.** `.storybook/main.ts` aliases
  `@/infra/apiClient` to `src/storybook/fakeApi.ts`. The global decorator `withAppProviders`
  gives each story a fresh Redux store, a fresh `QueryClient`, a `MemoryRouter`, a fake auth
  session and i18n. Configure it per story:

```ts
parameters: { app: {
  route: '/cart',
  auth: { status: 'anonymous', customer: null },
  store: [flowStatusChanged({ event: 'cart.add-item', status: 'running', … })],
  api: { 'GET cart': cart(), 'PATCH cart/*': (request) => ({ … }), 'DELETE cart/*': PENDING },
} }
```

- **Event capture.** The global decorator `withFlowEvents` lists every `flows:*` event a story
  emits in a panel under the story, and logs it to the Actions panel.
- **Play functions assert events.** `capturedFlowEvents(canvasElement)` returns the events of the
  story: `expect(…).toEqual([{ name: 'cart.add-item', detail: { … } }])`.
- **Stories run in Vitest.** `tests/stories/stories.test.tsx` runs every story with
  `composeStories` in jsdom (no browser), including its play function.
- **Event contract test.** In that same run, every captured event must pass the exported zod
  `input` of each flow that listens to it. A component cannot drift from its flow unnoticed.
- The toolbar switches the language (en / he, RTL).

## 11. Enforcement: the UI ratchet

| Rule | Checks |
|---|---|
| UI-001 | Imports only point down the layers: pages > templates > organisms > molecules > atoms. Code outside the UI layers never imports a component or a page; actions, flows and `lib/` keep to their own imports. |
| UI-002 | No `CustomEvent` or `dispatchEvent` (or event hooks) in atoms, molecules or templates. |
| UI-003 | No store, query or infra imports in atoms and molecules. Templates: no store, no navigation. |
| UI-004 | No `fetch`, `apiClient`, `infra/*`, `server.call` or flows runtime in any component (`components/**`, `pages/**`, stories). Pages may import `triggers/FlowScope`. |
| UI-005 | Every emitted event has a dom-trigger flow. An orphan event is an error. |
| UI-006 | Every dom trigger has an emitter or a documented external source. Warning: reported, not failing. |
| UI-007 | No hex colours, colour functions or inline `style=` in components. Tokens and Tailwind theme classes only. |
| UI-008 | Every atom, molecule and organism has a story. |
| UIF-001 | Flows code is browser-free: `actions/`, `lib/` and `flows/` use no `document`, `window`, `localStorage`, `sessionStorage`, `navigator`, `fetch` or React. |

| Where | What |
|---|---|
| `scripts/uiLayers.mjs` | The ONE layer table: denied imports and checks per layer. |
| `npm run lint` | `eslint.config.js` generates `no-restricted-imports`, `no-restricted-globals` and `no-restricted-syntax` per layer from that table. Fast feedback for UI-001…004, UI-007, UIF-001. Must stay at 0 errors, 0 warnings. |
| `npm test` → `tests/architecture.test.ts` | The scanner `tests/support/uiCheck.ts` (TypeScript AST) checks all nine rules over `src/`, plus negative fixtures that prove each rule fires. |
| `tests/architecture.baseline.json` | The ratchet. Each entry tolerates `count` violations of a `rule` in a `file`, with a `reason`. |

**The baseline can only go down.** The test fails when a violation appears that is not in the
baseline, AND when a baselined violation was fixed but its entry was not lowered or removed. The
baseline is currently empty: keep it that way. Fix the code, not the test. If a rule must change,
change it in this file, in `scripts/uiLayers.mjs` and in `tests/support/uiCheck.ts` together, on
purpose.

## 12. Design tokens

The starter ships a plain, neutral set: greys, one accent, a destructive colour, system fonts. It
is meant to be replaced: see [Use your own brand](../docs/recipes/use-your-own-brand.md).

- **Source:** `src/tokens/tokens.json`, in the W3C Design Tokens format (`$value`, `$type`, groups).
- **Generated:** `npm run tokens` writes `src/tokens/tokens.gen.css` (the CSS variables, on
  `:root`) and `src/tokens/tailwind.gen.ts` (the Tailwind theme extension). `npm run tokens:check`
  and a test fail when they are stale. Never edit the generated files.
- **One light theme.** There is no dark block and no theme switch.

| Group | Tokens | CSS variables | Tailwind |
|---|---|---|---|
| `color` (the palette) | `background`, `surface`, `muted`, `border`, `input`, `foreground`, `muted-foreground`, `accent`, `accent-foreground`, `destructive`, `destructive-foreground`, `ring`, `overlay` | `--color-<name>` | through the `shadcn` aliases |
| `shadcn` (aliases of the palette) | `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive` (+ `-foreground`), `border`, `input`, `ring`, `overlay` | `--<name>` | `bg-background`, `text-muted-foreground`, `bg-primary/90`, `bg-overlay` |
| `font` | `sans`, `mono` (system stacks) | `--font-<name>` | `font-sans`, `font-mono` |
| `spacing` | `0` … `24`, in quarter-rem steps (`0-5` is Tailwind's `0.5`) | `--space-<name>` | `p-4`, `gap-2`, `h-10` |
| `radius` | `sm`, `md`, `lg`, `xl`, `full` | `--radius-<name>` | `rounded-md`, `rounded-lg` |

- Components use the **shadcn names**. The brand accent is `primary`; shadcn's `accent` is the
  hover surface. A rebrand changes the palette, not the components.
- An alias of an opaque colour is emitted as RGB channels, so opacity modifiers work
  (`bg-primary/90`).
- **Contrast is tested.** `tests/tokens/contrast.test.ts` parses the generated CSS and checks the
  pairs the components render: text 4.5:1 on its surface, graphics and accents (fills, the focus
  ring, form-field borders) 3:1, and button text on the hover fills.
- No colour is written anywhere else: not in `index.css`, not in a component (UI-007).

## 13. Tests

`npm test` runs offline: no server, no database.

| Folder | Runs in | What |
|---|---|---|
| `tests/lib`, `tests/infra`, `tests/triggers` (and `tests/actions`, `tests/flows` once there are UI flows) | Node | Flows on the real engine and the real dom trigger (listening on an `EventTarget`), with fake ports (`tests/support/fakePorts.ts`). Until the app has UI flows, `tests/triggers/dom.test.ts` runs the fixture flows of `tests/support/fixtureFlows.ts`: status, `invalid`, drop, latest, route scoping, abort on stop. |
| `tests/contracts` | Node | `contracts.gen.ts` and `events.gen.ts` are fresh; schemas and types agree. |
| `tests/tokens` | Node | Generator output is fresh; contrast. |
| `tests/architecture.test.ts` | Node | The UI ratchet. |
| `tests/stories`, `tests/boot` | jsdom | Every story with its play function and the event contract; the boot wiring. |

Recipes: [`../docs/recipes/`](../docs/recipes/).
