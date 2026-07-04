import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5183,
    devCommand: 'vite dev --port 5183',
    workers: 1
});
