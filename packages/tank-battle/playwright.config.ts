import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5178,
    devCommand: 'vite dev --port 5178',
    workers: 1
});
