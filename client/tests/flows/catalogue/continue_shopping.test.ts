import { afterEach, describe, expect, it } from 'vitest';
import { startApp } from '../../support/appFlows';
import { flush } from '../../support/fakePorts';

describe('flows/catalogue/continue_shopping', () => {
  let app: ReturnType<typeof startApp>;
  afterEach(() => app.stop());

  it('goes back to the catalogue', async () => {
    app = startApp();
    expect(app.emit('catalogue.continue-shopping', {})).toBe(true);
    await flush();

    expect(app.mocks.nav.go).toHaveBeenCalledTimes(1);
    expect(app.mocks.nav.go).toHaveBeenCalledWith('/');
    expect(app.statusOf('catalogue.continue-shopping')).toMatchObject({ status: 'done', flowId: 'catalogue/continue_shopping', error: null });
    expect(app.names('catalogue.continue-shopping')).toEqual(['running', 'done']);
    // Navigation only: nothing is asked of the server.
    expect(app.mocks.server.call).not.toHaveBeenCalled();
  });
});
