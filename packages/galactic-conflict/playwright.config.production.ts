import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for testing against deployed production environment.
 *
 * Usage:
 *   npx playwright test --config=playwright.config.production.ts
 *
 *   # Override URL explicitly (custom domain / preview deploy)
 *   BASE_URL=https://galactic-conflict.barrybecker4.org npx playwright test --config=playwright.config.production.ts
 *
 *   # Convenience for Pages projects (defaults to https://<name>.pages.dev)
 *   PAGES_PROJECT=galactic-conflict npx playwright test --config=playwright.config.production.ts
 */
const baseURL =
    process.env.BASE_URL ||
    process.env.PAGES_URL ||
    (process.env.PAGES_PROJECT ? `https://${process.env.PAGES_PROJECT}.pages.dev` : undefined) ||
    'https://galactic-conflict.barrybecker4.org';

export default defineConfig({
    testDir: './tests/e2e',
    globalTeardown: './tests/e2e/global-teardown.ts',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: 1,
    reporter: [['html', { open: 'always' }]],
    use: {
        baseURL,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure'
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] }
        }
    ]
    // No webServer configuration - tests run against deployed app
});
