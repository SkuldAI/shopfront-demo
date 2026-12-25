import { afterEach, describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';
import { product, productPage } from '@/storybook/fixtures';
import { serverError, startApp } from '../../support/appFlows';
import { deferred, flush } from '../../support/fakePorts';

describe('flows/catalogue/search', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('asks the server for the matching products and shows them in the catalogue', async () => {
    app = startApp();
    const page = productPage([product()]);
    app.mocks.server.call.mockResolvedValue(page);

    expect(app.emit('catalogue.search', { q: ' tea ' })).toBe(true);
    await flush();

    expect(app.mocks.server.call).toHaveBeenCalledTimes(1);
    expect(app.mocks.server.call).toHaveBeenCalledWith('products/list_products', expect.objectContaining({ input: { q: 'tea' } }));
    expect(app.fakes.cached(queryKeys.products.list('tea'))).toEqual(page);
    expect(app.fakes.state().shopUi.catalogueQuery).toBe('tea');
    expect(app.statusOf('catalogue.search')).toMatchObject({ status: 'done', flowId: 'catalogue/search' });
  });

  it('the newest search wins: an older one still in flight is cancelled and never shown', async () => {
    app = startApp();
    const first = deferred<unknown>();
    app.mocks.server.call.mockImplementationOnce(() => first.promise).mockResolvedValueOnce(productPage([product({ _id: 'p2', name: 'Mug' })]));

    app.emit('catalogue.search', { q: 'te' });
    await flush();
    app.emit('catalogue.search', { q: 'mug' });
    await flush();
    first.resolve(productPage([product()]));
    await flush();

    expect(app.names('catalogue.search')).toEqual(['running', 'cancelled', 'running', 'done']);
    expect(app.fakes.state().shopUi.catalogueQuery).toBe('mug');
    expect(app.fakes.cached(queryKeys.products.list('te'))).toBeUndefined();
    expect(app.mocks.toast.show).not.toHaveBeenCalled();
  });

  it('a failed search says so, is reported, and leaves the catalogue as it was', async () => {
    app = startApp();
    app.mocks.server.call.mockRejectedValue(serverError(503));

    app.emit('catalogue.search', { q: 'tea' });
    await flush();

    expect(app.mocks.toast.show.mock.calls).toEqual([['catalogue.searchFailed', 'error']]);
    expect(app.mocks.monitor.captureError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ flow: 'catalogue/search', code: 'HTTP_503' }));
    expect(app.fakes.state().shopUi.catalogueQuery).toBe('');
    expect(app.mocks.cache.set).not.toHaveBeenCalled();
    expect(app.statusOf('catalogue.search')).toMatchObject({ status: 'done' });
  });

  it('rejects search text longer than the server takes', async () => {
    app = startApp();
    app.emit('catalogue.search', { q: 'x'.repeat(101) });
    await flush();
    expect(app.statusOf('catalogue.search')).toMatchObject({ status: 'invalid' });
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
