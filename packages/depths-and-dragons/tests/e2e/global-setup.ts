import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Runs after Playwright webServers are ready. Pages dist + .dev.vars are prepared by
 * `dev:wrangler:e2e` / `e2e:prepare` (webServer starts before globalSetup).
 */
export default async function globalSetup() {
    execSync('node tests/e2e/prepare-env.mjs', { cwd: packageRoot, stdio: 'inherit' });

    const workerJs = path.join(packageRoot, 'dist', '_worker.js');
    if (!fs.existsSync(workerJs)) {
        throw new Error(
            `E2E globalSetup: missing ${workerJs} — webServer should have built dist via dev:wrangler:e2e`
        );
    }
}
