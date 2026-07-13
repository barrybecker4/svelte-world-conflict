#!/usr/bin/env node
/**
 * Vite build for Cloudflare Pages packages.
 * When CF_PAGES=1 or VERIFY_BUILD=1, run Vitest + Playwright smoke/waiting-room
 * first and fail the build if any step fails.
 * Nested builds (e.g. Playwright globalSetup) set PAGES_BUILD_INNER=1 and skip
 * those gates so they only produce dist.
 *
 * Usage (from a package directory): node ../../scripts/pages-build.mjs
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = process.cwd();
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
const scripts = pkg.scripts ?? {};

// Nested `npm run build` from Playwright globalSetup must not re-enter verify/e2e
// (CF_PAGES=1 / VERIFY_BUILD=1 stay set in the environment).
const nestedBuild = process.env.PAGES_BUILD_INNER === '1';
const shouldVerify =
    !nestedBuild && (process.env.CF_PAGES === '1' || process.env.VERIFY_BUILD === '1');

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

if (shouldVerify) {
    process.env.PAGES_BUILD_INNER = '1';

    if (!process.env.CI) {
        process.env.CI = 'true';
    }

    const hasE2e =
        typeof scripts['test:e2e:smoke'] === 'string' ||
        typeof scripts['test:e2e:waiting-room'] === 'string';

    if (hasE2e) {
        run('npx playwright install chromium');
    }

    if (typeof scripts.test === 'string') {
        run('npm run test');
    }

    if (pkg.name === 'depths-and-dragons') {
        run('npm run test -w @dnd/game-core', { cwd: repoRoot });
    }

    if (typeof scripts['test:e2e:smoke'] === 'string') {
        run('npm run test:e2e:smoke');
    }

    if (typeof scripts['test:e2e:waiting-room'] === 'string') {
        run('npm run test:e2e:waiting-room');
    }
}

run('vite build');
