import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5177,
    devCommand: 'npm run dev:wrangler:e2e',
    reuseExistingServer: false,
    // Dist-only wrangler (globalSetup builds dist); keep under the old 5-minute CF hang.
    devServerTimeout: 120 * 1000,
    workers: 1,
    globalSetup: './tests/e2e/global-setup.ts',
    extraWebServers: [
        {
            command: 'npm run dev:depths-session:e2e',
            cwd: '../..',
            url: 'http://localhost:8788/',
            timeout: 180 * 1000
        }
    ]
});
