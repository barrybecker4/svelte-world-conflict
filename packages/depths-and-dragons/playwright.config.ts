import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5177,
    devCommand: 'npm run dev:wrangler:e2e',
    reuseExistingServer: false,
    devServerTimeout: 300 * 1000,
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
