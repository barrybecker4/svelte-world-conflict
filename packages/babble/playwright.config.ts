import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5185,
    devCommand: 'vite dev --port 5185',
    workers: 1
});
