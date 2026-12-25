import { useEffect, type ReactNode } from 'react';
import { scopeFlows } from '@/triggers/dom';

interface FlowScopeProps {
  /** Flow-id prefix, e.g. `cart/`: every flow under it listens only while this is mounted. */
  prefix: string;
  children: ReactNode;
}

/**
 * Route scoping for UI flows: a thin wrapper over dom-trigger's `trigger.scope(prefix)`. A page
 * (or the layout route of a section) wraps its content in `<FlowScope prefix="cart/">`: on
 * mount the dom triggers of `cart/*` are attached, on unmount they are removed and their running flows are aborted (status
 * `cancelled`, not an error). StrictMode's mount → unmount → mount is safe: scopes are
 * reference-counted and the release is idempotent.
 */
export function FlowScope({ prefix, children }: FlowScopeProps) {
  useEffect(() => scopeFlows(prefix), [prefix]);

  return <>{children}</>;
}
