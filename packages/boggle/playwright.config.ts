import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5181,
    devCommand: 'vite dev --port 5181',
    workers: 1
});
