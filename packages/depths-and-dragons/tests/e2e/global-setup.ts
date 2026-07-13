import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseDevVars(content: string): Record<string, string> {
    const vars: Record<string, string> = {};
    for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        vars[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
    return vars;
}

function serializeDevVars(vars: Record<string, string>): string {
    return Object.entries(vars)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');
}

function mergeDevVarsFile(filePath: string, additions: Record<string, string>) {
    const existing = fs.existsSync(filePath) ? parseDevVars(fs.readFileSync(filePath, 'utf-8')) : {};
    fs.writeFileSync(filePath, serializeDevVars({ ...existing, ...additions }));
}

function removeDevVarsKeys(filePath: string, keys: string[]) {
    if (!fs.existsSync(filePath)) return;
    const existing = parseDevVars(fs.readFileSync(filePath, 'utf-8'));
    for (const key of keys) delete existing[key];
    fs.writeFileSync(filePath, serializeDevVars(existing));
}

export default async function globalSetup() {
    const sessionSecret = process.env.SESSION_SIGNING_SECRET || 'e2e-local-test-secret-at-least-32-characters';
    const hostEmail = process.env.E2E_DND_HOST_EMAIL || 'e2e-host@test.local';

    mergeDevVarsFile(path.join(packageRoot, '.dev.vars'), {
        E2E_TEST_MODE: 'true',
        SESSION_SIGNING_SECRET: sessionSecret,
        ENTITLEMENT_ALLOWLIST_EMAILS: hostEmail,
        REQUIRE_PAID_SUBSCRIPTION: 'false'
    });

    mergeDevVarsFile(path.join(packageRoot, 'worker', '.dev.vars'), {
        SESSION_SIGNING_SECRET: sessionSecret,
        ENTITLEMENT_ALLOWLIST_EMAILS: hostEmail,
        REQUIRE_PAID_SUBSCRIPTION: 'false'
    });
    // E2E stub LLM is passed via `dev:depths-session:e2e` (--var), not .dev.vars — avoids polluting normal dev.
    removeDevVarsKeys(path.join(packageRoot, 'worker', '.dev.vars'), ['E2E_STUB_LLM', 'DND_SKIP_BEAT_PLAN']);

    // Vite-only: do not run `npm run build` (pages-build.mjs) — under CF_PAGES/VERIFY_BUILD that
    // re-enters unit/e2e gates and leaves wrangler serving an empty dist (GET / → 404).
    const env = { ...process.env };
    delete env.CF_PAGES;
    delete env.VERIFY_BUILD;
    execSync('npm run build:server', { cwd: packageRoot, stdio: 'inherit', env });

    const workerJs = path.join(packageRoot, 'dist', '_worker.js');
    if (!fs.existsSync(workerJs)) {
        throw new Error(
            `E2E globalSetup: missing ${workerJs} after build:server — wrangler would 404 on GET /`
        );
    }
}
