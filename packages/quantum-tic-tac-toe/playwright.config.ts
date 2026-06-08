import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5175,
    devCommand: 'vite dev --port 5175',
    workers: 1
});
