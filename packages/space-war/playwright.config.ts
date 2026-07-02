import { createPlaywrightConfig } from 'e2e-shared/config/createPlaywrightConfig';

export default createPlaywrightConfig({
    port: 5182,
    devCommand: 'npm run dev:wrangler',
    workers: 1
});
