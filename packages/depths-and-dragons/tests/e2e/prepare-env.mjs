/**
 * Prepare .dev.vars for depths Pages + session worker before Playwright webServers start.
 * Playwright starts webServer before globalSetup, so auth secrets and dist must be ready
 * inside the webServer command — not in globalSetup.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseDevVars(content) {
    const vars = {};
    for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        vars[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
    return vars;
}

function serializeDevVars(vars) {
    return Object.entries(vars)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');
}

function mergeDevVarsFile(filePath, additions) {
    const existing = fs.existsSync(filePath) ? parseDevVars(fs.readFileSync(filePath, 'utf-8')) : {};
    fs.writeFileSync(filePath, serializeDevVars({ ...existing, ...additions }));
}

function removeDevVarsKeys(filePath, keys) {
    if (!fs.existsSync(filePath)) return;
    const existing = parseDevVars(fs.readFileSync(filePath, 'utf-8'));
    for (const key of keys) delete existing[key];
    fs.writeFileSync(filePath, serializeDevVars(existing));
}

const sessionSecret =
    process.env.SESSION_SIGNING_SECRET || 'e2e-local-test-secret-at-least-32-characters';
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

// Stub LLM is passed via wrangler --var on the session e2e command, not .dev.vars.
removeDevVarsKeys(path.join(packageRoot, 'worker', '.dev.vars'), ['E2E_STUB_LLM', 'DND_SKIP_BEAT_PLAN']);
