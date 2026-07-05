import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5176,
    devCommand: 'vite dev --port 5176',
    reuseExistingServer: false,
    workers: 1
});
