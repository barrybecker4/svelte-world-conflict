#!/usr/bin/env node
/**
 * Scaffold thin platform SSO for game packages (Phase 5 rollout).
 * Run from repo root: node scripts/scaffold-thin-sso.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const AUTH_KV_ID = 'f78b2e9e01e44b6880b8ec6b703193a1';

/** @type {Array<{ pkg: string, appName: string, port: number, host: string, configFn: string }>} */
const GAMES = [
    { pkg: 'babble', appName: 'Babble', port: 5185, host: 'https://babble.barrybecker4.org', configFn: 'getBabbleAuthConfig' },
    { pkg: 'boggle', appName: 'Word Shake', port: 5181, host: 'https://word-shake.barrybecker4.org', configFn: 'getBoggleAuthConfig' },
    { pkg: 'capablanca-shogi', appName: 'Capablanca Shogi', port: 5179, host: 'https://capablanca-shogi.barrybecker4.org', configFn: 'getCapablancaAuthConfig' },
    { pkg: 'fermi-showdown', appName: 'Fermi Showdown', port: 5176, host: 'https://fermi-showdown.barrybecker4.org', configFn: 'getFermiAuthConfig' },
    { pkg: 'galactopoly', appName: 'Galactopoly', port: 5174, host: 'https://galactopoly.barrybecker4.org', configFn: 'getGalactopolyAuthConfig' },
    { pkg: 'into-the-singularity', appName: 'Into the Singularity', port: 5175, host: 'https://into-the-singularity.barrybecker4.org', configFn: 'getSingularityAuthConfig' },
    { pkg: 'quantum-tic-tac-toe', appName: 'Quantum Tic-Tac-Toe', port: 5175, host: 'https://quantum-tic-tac-toe.barrybecker4.org', configFn: 'getQuantumTttAuthConfig' },
    { pkg: 'space-war', appName: 'Space War', port: 5182, host: 'https://space-war.barrybecker4.org', configFn: 'getSpaceWarAuthConfig' },
    { pkg: 'splash', appName: 'Splash', port: 5189, host: 'https://splash.barrybecker4.org', configFn: 'getSplashAuthConfig' },
    { pkg: 'tank-battle', appName: 'Tank Battle', port: 5178, host: 'https://tank-battle.barrybecker4.org', configFn: 'getTankBattleAuthConfig' },
    { pkg: 'tic-tac-toe', appName: 'Tic Tac Toe', port: 5174, host: 'https://tic-tac-toe.barrybecker4.org', configFn: 'getTicTacToeAuthConfig' },
    { pkg: 'warfront', appName: 'Warfront', port: 5186, host: 'https://warfront.barrybecker4.org', configFn: 'getWarfrontAuthConfig' },
    { pkg: 'web-hockey', appName: 'Web Hockey', port: 5188, host: 'https://web-hockey.barrybecker4.org', configFn: 'getWebHockeyAuthConfig' }
];

const AUTH_VARS = {
    AUTH_COOKIE_DOMAIN: '.barrybecker4.org',
    AUTH_COOKIE_NAME: 'bb4_auth_session',
    ACCOUNT_PLATFORM_URL: 'https://account.barrybecker4.org'
};

function authConfigTs(g) {
    return `import { getEnv, createThinGameAuthConfig, type AuthKV } from 'multiplayer-framework/server';
import type { AuthConfig } from 'multiplayer-framework/shared';

export async function getMergedServerEnv(platform: App.Platform | undefined): Promise<Record<string, unknown>> {
    const platformEnv = (platform?.env ?? {}) as Record<string, unknown>;
    const devVars = await getEnv(undefined);
    return { ...devVars, ...platformEnv };
}

export function ${g.configFn}(env: Record<string, unknown>): AuthConfig {
    return createThinGameAuthConfig(env, {
        appName: ${JSON.stringify(g.appName)},
        defaultAppBaseUrl: ${JSON.stringify(`http://localhost:${g.port}`)}
    });
}

export function getAuthKv(platform: App.Platform | undefined): AuthKV | undefined {
    return platform?.env?.AUTH_KV as AuthKV | undefined;
}
`;
}

function hooksTs(g) {
    return `import type { Handle } from '@sveltejs/kit';
import { getAuthContext } from 'multiplayer-framework/server';
import { getAuthKv, getMergedServerEnv, ${g.configFn} } from '#lib/server/auth/authConfig.js';

export const handle: Handle = async ({ event, resolve }) => {
    const kv = getAuthKv(event.platform);
    const env = await getMergedServerEnv(event.platform);
    const config = ${g.configFn}(env);
    const ctx = await getAuthContext(event.request, kv, config, env);
    event.locals.user = ctx.user;
    return resolve(event);
};
`;
}

function layoutServerTs() {
    return `import type { LayoutServerLoad } from './$types';
import { buildPlatformSsoLayoutData } from 'multiplayer-framework/server';
import { getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const load: LayoutServerLoad = async ({ locals, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    return buildPlatformSsoLayoutData({
        env,
        user: locals.user,
        origin: url.origin
    });
};
`;
}

function patchAppDts(content) {
    let next = content;
    if (!next.includes('Locals.user') && !next.includes('user: import(')) {
        next = next.replace(
            /interface Locals \{\s*\}/,
            `interface Locals {
            user: import('multiplayer-framework/shared').User | null;
        }`
        );
        if (!next.includes('user: import(')) {
            next = next.replace(
                /interface Locals \{/,
                `interface Locals {
            user: import('multiplayer-framework/shared').User | null;`
            );
        }
    }
    if (!next.includes('AUTH_KV')) {
        next = next.replace(
            /(env:\s*\{)/,
            `$1
                AUTH_KV?: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                };
                SESSION_SIGNING_SECRET?: string;
                AUTH_APP_BASE_URL?: string;
                AUTH_COOKIE_DOMAIN?: string;
                ACCOUNT_PLATFORM_URL?: string;`
        );
    }
    return next;
}

function formatInlineVars(existingVarsLine, host) {
    // existing: vars = { A = "x", B = "y" }  or vars = { A = "x" }
    const inner = existingVarsLine.replace(/^vars\s*=\s*\{\s*/, '').replace(/\s*\}\s*$/, '');
    const parts = inner
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .filter(p => !p.startsWith('AUTH_COOKIE_') && !p.startsWith('ACCOUNT_PLATFORM') && !p.startsWith('AUTH_APP_BASE'));
    parts.push(`AUTH_COOKIE_DOMAIN = ${JSON.stringify(AUTH_VARS.AUTH_COOKIE_DOMAIN)}`);
    parts.push(`AUTH_COOKIE_NAME = ${JSON.stringify(AUTH_VARS.AUTH_COOKIE_NAME)}`);
    parts.push(`ACCOUNT_PLATFORM_URL = ${JSON.stringify(AUTH_VARS.ACCOUNT_PLATFORM_URL)}`);
    parts.push(`AUTH_APP_BASE_URL = ${JSON.stringify(host)}`);
    return `vars = { ${parts.join(', ')} }`;
}

function patchWrangler(content, host) {
    let next = content;
    if (!next.includes('binding = "AUTH_KV"') && !next.includes('binding = \'AUTH_KV\'')) {
        // Local AUTH_KV after first kv_namespaces block or after [vars]
        const localAuth = `

[[kv_namespaces]]
binding = "AUTH_KV"
id = "local-dev-auth-kv"
preview_id = "local-dev-auth-kv"
`;
        if (next.includes('[[kv_namespaces]]')) {
            // insert after last top-level [[kv_namespaces]] before [env.
            const envIdx = next.search(/\n\[env\./);
            if (envIdx === -1) {
                next += localAuth;
            } else {
                // Find end of first kv block section at top level
                const beforeEnv = next.slice(0, envIdx);
                const afterEnv = next.slice(envIdx);
                if (!beforeEnv.includes('binding = "AUTH_KV"')) {
                    next = beforeEnv.trimEnd() + localAuth + afterEnv;
                }
            }
        } else {
            next += localAuth;
        }
    }

    // Inline vars style: [env.preview]\nvars = { ... }
    next = next.replace(/(\[env\.(preview|production)\]\s*\n)vars\s*=\s*\{[^}]+\}/g, (full, header) => {
        const varsLine = full.slice(header.length);
        return header + formatInlineVars(varsLine, host);
    });

    // Split vars style: [env.preview]\nvars = { ROOM... }
    // already handled by regex above

    // kv_namespaces = [ { binding = "X", id = "..." } ]
    next = next.replace(
        /kv_namespaces\s*=\s*\[([\s\S]*?)\]/g,
        (full, inner) => {
            if (inner.includes('AUTH_KV')) return full;
            const trimmed = inner.trim().replace(/,?\s*$/, '');
            return `kv_namespaces = [\n    ${trimmed},\n    { binding = "AUTH_KV", id = "${AUTH_KV_ID}" }\n]`;
        }
    );

    // [[env.preview.kv_namespaces]] style — add AUTH_KV after last SNAKE_KV style block for each env
    for (const env of ['preview', 'production']) {
        const marker = `[[env.${env}.kv_namespaces]]`;
        if (!next.includes(marker)) continue;
        if (next.includes(`[[env.${env}.kv_namespaces]]\nbinding = "AUTH_KV"`) ||
            next.match(new RegExp(`\\[\\[env\\.${env}\\.kv_namespaces\\]\\]\\s*\\nbinding = "AUTH_KV"`))) {
            continue;
        }
        // Append AUTH_KV block after the last env.*.kv_namespaces for this env
        const re = new RegExp(`(\\[\\[env\\.${env}\\.kv_namespaces\\]\\][\\s\\S]*?id = "[^"]+")(?!\\s*\\[\\[env\\.${env}\\.kv_namespaces\\]\\])`);
        const match = next.match(re);
        if (match) {
            const insert = `${match[0]}

[[env.${env}.kv_namespaces]]
binding = "AUTH_KV"
id = "${AUTH_KV_ID}"`;
            next = next.replace(match[0], insert);
        }

        // Also ensure vars include AUTH_* for split style
        const varsRe = new RegExp(`(\\[env\\.${env}\\]\\s*\\n)vars\\s*=\\s*\\{([^}]+)\\}`);
        next = next.replace(varsRe, (full, header, inner) => {
            if (inner.includes('AUTH_COOKIE_DOMAIN')) return full;
            return header + formatInlineVars(`vars = { ${inner} }`, host);
        });
    }

    return next;
}

for (const g of GAMES) {
    const pkgRoot = path.join(ROOT, 'packages', g.pkg);
    const authDir = path.join(pkgRoot, 'src/lib/server/auth');
    fs.mkdirSync(authDir, { recursive: true });
    fs.writeFileSync(path.join(authDir, 'authConfig.ts'), authConfigTs(g));
    fs.writeFileSync(path.join(pkgRoot, 'src/hooks.server.ts'), hooksTs(g));
    fs.writeFileSync(path.join(pkgRoot, 'src/routes/+layout.server.ts'), layoutServerTs());

    const appDtsPath = path.join(pkgRoot, 'src/app.d.ts');
    if (fs.existsSync(appDtsPath)) {
        const patched = patchAppDts(fs.readFileSync(appDtsPath, 'utf8'));
        fs.writeFileSync(appDtsPath, patched);
    }

    const wranglerPath = path.join(pkgRoot, 'wrangler.toml');
    const wrangled = patchWrangler(fs.readFileSync(wranglerPath, 'utf8'), g.host);
    fs.writeFileSync(wranglerPath, wrangled);
    console.log('scaffolded', g.pkg);
}
