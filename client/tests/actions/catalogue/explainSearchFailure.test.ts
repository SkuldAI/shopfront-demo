import { describe, expect, it } from 'vitest';
import { explainSearchFailure } from '@/actions/catalogue/explainSearchFailure';
import { fakePorts } from '../../support/fakePorts';

describe('actions/catalogue/explainSearchFailure', () => {
  it('says the search failed, reports it and ends the flow: the list keeps what it showed', () => {
    const { ports, mocks } = fakePorts();

    const out = explainSearchFailure({ runId: 'run-1', fallbackFrom: { action: 'step', message: 'timed out', code: 'ETIMEDOUT' } }, ports);

    expect(mocks.toast.show).toHaveBeenCalledWith('catalogue.searchFailed', 'error');
    const [error, context] = mocks.monitor.captureError.mock.calls[0] as unknown as [Error, Record<string, unknown>];
    expect(error.message).toBe('timed out');
    expect(context).toEqual({ flow: 'catalogue/search', code: 'ETIMEDOUT', runId: 'run-1' });
    expect(out).toMatchObject({ runId: 'run-1', failed: 'ETIMEDOUT', $$: { done: true } });
    expect(mocks.cache.set).not.toHaveBeenCalled();
  });

  it('ends the flow even when the failure carries no detail', () => {
    const { ports, mocks } = fakePorts();
    expect(explainSearchFailure({}, ports)).toEqual({ failed: 'error', $$: { done: true } });
    expect((mocks.monitor.captureError.mock.calls[0] as unknown as [Error])[0].message).toBe('product search failed');
  });
});
