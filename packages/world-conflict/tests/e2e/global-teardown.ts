/**
 * Global teardown for Playwright tests.
 *
 * This adds a small delay before the test process exits, allowing
 * the Vite dev server to finish processing any pending SSR requests.
 * Without this, the module runner can be disconnected while still
 * handling requests, causing "transport was disconnected" errors.
 */
async function globalTeardown() {
    // Give the Vite dev server time to finish pending requests
    // before Playwright kills it
    await new Promise((resolve) => setTimeout(resolve, 500));
}

export default globalTeardown;
