import { defineConfig, devices } from '@playwright/test';

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
    testDir: './tests/e2e',
    globalTeardown: './tests/e2e/global-teardown.ts',
    /* Run tests in files in parallel */
    fullyParallel: true,
    /* Fail the build on CI if you accidentally left test.only in the source code. */
    forbidOnly: !!process.env.CI,
    /* Retry on CI only */
    retries: process.env.CI ? 2 : 0,
    /* Run tests sequentially in local dev for easier debugging/observation */
    workers: 1, // Always run one at a time (use --workers=N to override)
    /* Reporter to use. See https://playwright.dev/docs/test-reporters */
    reporter: [['html', { open: 'always' }]],
    /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
    use: {
        /* Base URL to use in actions like `await page.goto('/')`. */
        baseURL: 'http://localhost:5174',
        /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
        trace: 'on-first-retry',
        /* Screenshot on failure */
        screenshot: 'only-on-failure'
    },

    /* Configure projects for major browsers */
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] }
        }
    ],

    /* Run your local dev server before starting the tests */
    webServer: [
        {
            command: 'npm run dev',
            url: 'http://localhost:5174',
            reuseExistingServer: !process.env.CI,
            timeout: 120 * 1000,
            stdout: 'pipe',  // to see output
            stderr: 'pipe'   // to see errors
        },
        {
            // Use npx to run wrangler (works regardless of where it's installed)
            // Wrangler dev defaults to port 8787 for workers
            command: 'npx wrangler dev',
            cwd: '../multiplayer-framework/src/worker',
            url: 'http://localhost:8787/health', // Use health check endpoint
            reuseExistingServer: !process.env.CI,
            timeout: 120 * 1000,
            stdout: 'pipe',
            stderr: 'pipe'
        }
    ]
});
