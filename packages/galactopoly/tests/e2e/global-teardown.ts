/**
 * Global teardown for Playwright tests.
 * Adds a small delay before Playwright kills the web server processes,
 * allowing any pending SSR requests to complete gracefully.
 */
async function globalTeardown() {
    await new Promise((resolve) => setTimeout(resolve, 500));
}

export default globalTeardown;
