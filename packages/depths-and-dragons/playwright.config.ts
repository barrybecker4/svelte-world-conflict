import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';
import path from 'path';
import { fileURLToPath } from 'url';

const packageRoot = path.dirname(fileURLToPath(import.meta.url));

export default createPlaywrightConfig({
    port: 5177,
    devCommand: 'npm run dev:wrangler:e2e',
    reuseExistingServer: process.env.E2E_REUSE_SERVERS === 'true',
    devServerTimeout: 300 * 1000,
    workers: 1,
    globalSetup: path.join(packageRoot, 'tests/e2e/global-setup.ts'),
    extraWebServers: [
        {
            command: 'npm run dev:depths-session',
            cwd: path.join(packageRoot, '../..'),
            url: 'http://localhost:8788/',
            timeout: 180 * 1000
        }
    ]
});
