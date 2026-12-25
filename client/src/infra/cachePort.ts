/** The `cache` port: the TanStack QueryClient, narrowed to what UI flows may do with server state. */
import type { QueryClient } from '@tanstack/react-query';
import type { Ports } from './unsafe';

export function createCachePort(queryClient: Pick<QueryClient, 'invalidateQueries' | 'setQueryData' | 'clear'>): Ports['cache'] {
  return {
    // Not awaited: a flow should not wait for the refetch it kicked off.
    invalidate: (key) => { void queryClient.invalidateQueries({ queryKey: key }); },
    set: (key, value) => { queryClient.setQueryData(key, value as never); },
    // Sign-out: nothing a customer loaded may be shown to the next one.
    clear: () => { queryClient.clear(); },
  };
}
