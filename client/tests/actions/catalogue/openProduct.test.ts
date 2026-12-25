import { describe, expect, it } from 'vitest';
import { openProduct } from '@/actions/catalogue/openProduct';
import { fakePorts } from '../../support/fakePorts';

describe('actions/catalogue/openProduct', () => {
  it('navigates to /products/p1 and passes the flow data on untouched', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1', detail: { productId: 'p1' } };

    expect(openProduct(data as never, ports)).toBe(data);
    expect(mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(mocks.nav.go).toHaveBeenCalledWith('/products/p1');
  });

  it('escapes the id: it is one path segment whatever it holds', () => {
    const { ports, mocks } = fakePorts();
    openProduct({ detail: { productId: 'a/b ?c' } } as never, ports);
    expect(mocks.nav.go).toHaveBeenCalledWith('/products/a%2Fb%20%3Fc');
  });
});
