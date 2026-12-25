import { describe, expect, it } from 'vitest';
import { openCatalogue } from '@/actions/catalogue/openCatalogue';
import { fakePorts } from '../../support/fakePorts';

describe('actions/catalogue/openCatalogue', () => {
  it('navigates to / and passes the flow data on untouched', () => {
    const { ports, mocks } = fakePorts();
    const data = { runId: 'run-1' };

    expect(openCatalogue(data as never, ports)).toBe(data);
    expect(mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(mocks.nav.go).toHaveBeenCalledWith('/');
  });
});
