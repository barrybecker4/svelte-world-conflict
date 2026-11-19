#!/usr/bin/env node
/**
 * Vite build for Cloudflare Pages packages.
 * When CF_PAGES=1 or VERIFY_BUILD=1, run Vitest (and, locally, Playwright) before
 * vite build and fail if those steps fail.
 *
 * Playwright smoke/waiting-room is skipped on Cloudflare Pages (CF_PAGES=1): that
 * environment cannot reliably run wrangler pages/session workers during the deploy
 * build (GET / stays 404 → multi-minute webServer timeout). Use GitHub Actions e2e or
 * local `npm run build:ci` / `VERIFY_BUILD=1` (without CF_PAGES) for E2E gates.
 * Nested builds set PAGES_BUILD_INNER=1 and skip verify entirely.
 *
 * Usage (from a package directory): node ../../scripts/pages-build.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = process.cwd();
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
const scripts = pkg.scripts ?? {};

const onCloudflarePages = process.env.CF_PAGES === '1';
// Nested `npm run build` from Playwright globalSetup must not re-enter verify/e2e.
const nestedBuild = process.env.PAGES_BUILD_INNER === '1';
const shouldVerify =
    !nestedBuild && (onCloudflarePages || process.env.VERIFY_BUILD === '1');
// Full browser E2E only when not inside a Pages build machine.
const shouldRunE2e = shouldVerify && !onCloudflarePages;

/** Matches Node-builtin imports that Cloudflare Pages' upload esbuild cannot resolve. */
const BARE_NODE_CRYPTO_IMPORT =
    /^\s*(?:import(?:\s+[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|const\s+\w+\s*=\s*require\s*\()\s*['"]crypto['"]/m;

function run(command, { cwd = packageDir } = {}) {
    console.log(`\n[pages-build] ${command}${cwd !== packageDir ? ` (cwd: ${cwd})` : ''}`);
    const result = spawnSync(command, {
        cwd,
        shell: true,
        stdio: 'inherit',
        env: process.env
    });
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

function walkFiles(dir, out = []) {
    if (!existsSync(dir)) return out;
    for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        const st = statSync(full);
        if (st.isDirectory()) walkFiles(full, out);
        else if (/\.(js|mjs|cjs)$/.test(name)) out.push(full);
    }
    return out;
}

function assertNoBareNodeCryptoImports(rootDir) {
    const hits = [];
    for (const file of walkFiles(rootDir)) {
        const text = readFileSync(file, 'utf8');
        if (BARE_NODE_CRYPTO_IMPORT.test(text)) {
            hits.push(path.relative(packageDir, file));
        }
    }
    if (hits.length > 0) {
        console.error(
            '\n[pages-build] Bare Node "crypto" import(s) in worker/SSR output — ' +
                'Cloudflare Pages upload will fail with "Could not resolve \\"crypto\\"":\n  - ' +
                hits.join('\n  - ')
        );
        process.exit(1);
    }
}

if (shouldVerify) {
    process.env.PAGES_BUILD_INNER = '1';

    if (!process.env.CI) {
        process.env.CI = 'true';
    }

    const hasE2e =
        typeof scripts['test:e2e:smoke'] === 'string' ||
        typeof scripts['test:e2e:waiting-room'] === 'string';

    if (shouldRunE2e && hasE2e) {
        run('npx playwright install chromium');
    } else if (onCloudflarePages && hasE2e) {
        console.log(
            '\n[pages-build] Skipping Playwright E2E on CF_PAGES=1 (use GitHub Actions or local VERIFY_BUILD=1)'
        );
    }

    if (typeof scripts.test === 'string') {
        run('npm run test');
    }

    if (pkg.name === 'depths-and-dragons') {
        run('npm run test -w @dnd/game-core', { cwd: repoRoot });
    }

    if (shouldRunE2e && typeof scripts['test:e2e:smoke'] === 'string') {
        run('npm run test:e2e:smoke');
    }

    if (shouldRunE2e && typeof scripts['test:e2e:waiting-room'] === 'string') {
        run('npm run test:e2e:waiting-room');
    }
}

run('vite build');

// Cloudflare Pages rebundles dist/_worker.js with esbuild (wrangler 3.x on CI).
// Bare `import … from "crypto"` (Node builtin) fails that step. Fail fast here
// instead of after a long Pages upload.
assertNoBareNodeCryptoImports(path.join(packageDir, '.svelte-kit'));
assertNoBareNodeCryptoImports(path.join(packageDir, 'dist'));

// adapter-cloudflare 8's worker entry calls server.respond() without `platform`,
// so event.platform is missing and KV routes throw "Platform not available".
// adapter 7 passed { env, ctx, context, caches, cf }. Restore that when absent.
const workerPath = path.join(packageDir, 'dist', '_worker.js');
if (existsSync(workerPath)) {
    const worker = readFileSync(workerPath, 'utf8');
    const respondCall = 'return await server.respond(req, {\n\t\t\tgetClientAddress() {';
    if (!worker.includes('platform:') && worker.includes(respondCall) && worker.includes('async fetch(req, env) {')) {
        const patched = worker
            .replace('async fetch(req, env) {', 'async fetch(req, env, ctx) {')
            .replace(
                respondCall,
                'return await server.respond(req, {\n\t\t\tplatform: { env, ctx, context: ctx, caches, cf: req.cf },\n\t\t\tgetClientAddress() {'
            );
        writeFileSync(workerPath, patched);
        console.log('[pages-build] Passed event.platform from the Cloudflare worker entry');
    }
}
