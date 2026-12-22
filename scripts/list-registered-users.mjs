#!/usr/bin/env node
/**
 * List Platform Accounts stored in AUTH_KV.
 *
 * Wrangler KV commands default to local storage, so this script always passes
 * --remote unless --local is set.
 *
 * Usage:
 *   npm run list:accounts
 *   npm run list:accounts -- --json
 *   npm run list:accounts -- --local
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REMOTE_NAMESPACE_ID = 'f78b2e9e01e44b6880b8ec6b703193a1';
const LOCAL_NAMESPACE_ID = 'local-dev-auth-kv';
const LOCAL_PERSIST_TO = path.join(ROOT, '.wrangler/local-sso');
const USER_PREFIX = 'auth:user:';
const BULK_GET_LIMIT = 100;

/**
 * @param {string[]} argv
 * @returns {{ local: boolean, json: boolean, help: boolean }}
 */
export function parseArgs(argv) {
    const opts = { local: false, json: false, help: false };
    for (const arg of argv) {
        if (arg === '--help' || arg === '-h') opts.help = true;
        else if (arg === '--json') opts.json = true;
        else if (arg === '--local') opts.local = true;
        else throw new Error(`Unknown argument: ${arg}`);
    }
    return opts;
}

/**
 * @param {Record<string, string | null | undefined>} bulk
 * @returns {Array<{
 *   id: string,
 *   email: string,
 *   displayName: string | null,
 *   verified: boolean,
 *   newsletter: boolean,
 *   createdAt: number
 * }>}
 */
export function parseBulkGetUsers(bulk) {
    const users = [];
    for (const [key, raw] of Object.entries(bulk ?? {})) {
        if (!raw) continue;
        let parsed;
        try {
            parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        } catch {
            throw new Error(`Could not parse user record for ${key}`);
        }
        users.push({
            id: parsed.id ?? key.slice(USER_PREFIX.length),
            email: parsed.email ?? '',
            displayName: parsed.displayName ?? null,
            verified: parsed.emailVerifiedAt != null,
            newsletter: parsed.newsletterOptInAt != null,
            createdAt: parsed.createdAt ?? 0
        });
    }
    users.sort((a, b) => a.createdAt - b.createdAt || a.email.localeCompare(b.email));
    return users;
}

/**
 * @param {ReturnType<typeof parseBulkGetUsers>} users
 */
export function formatAccountsTable(users) {
    const noun = users.length === 1 ? 'account' : 'accounts';
    const header = ['email', 'displayName', 'verified', 'newsletter', 'created'];
    const rows = users.map(user => [
        user.email,
        user.displayName || '-',
        user.verified ? 'yes' : 'unverified',
        user.newsletter ? 'yes' : 'no',
        user.createdAt ? new Date(user.createdAt).toISOString() : '-'
    ]);
    const widths = header.map((label, i) => Math.max(label.length, ...rows.map(row => String(row[i]).length)));
    const line = cols => cols.map((col, i) => String(col).padEnd(widths[i])).join('  ');
    return [
        `${users.length} registered ${noun}`,
        '',
        line(header),
        line(widths.map(w => '-'.repeat(w))),
        ...rows.map(line)
    ].join('\n');
}

function wranglerBin() {
    return path.join(ROOT, 'node_modules/.bin/wrangler');
}

function locationArgs(local) {
    if (local) {
        return ['--namespace-id', LOCAL_NAMESPACE_ID, '--local', '--persist-to', LOCAL_PERSIST_TO];
    }
    return ['--namespace-id', REMOTE_NAMESPACE_ID, '--remote'];
}

function runWrangler(args) {
    const result = spawnSync(wranglerBin(), args, {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
        const detail = (result.stderr || result.stdout || '').trim();
        throw new Error(detail || `wrangler ${args.join(' ')} failed`);
    }
    return result.stdout;
}

function parseJsonOutput(stdout, label) {
    const start =
        stdout.indexOf('{') === -1
            ? stdout.indexOf('[')
            : Math.min(...[stdout.indexOf('{'), stdout.indexOf('[')].filter(i => i >= 0));
    if (start < 0) throw new Error(`No JSON in ${label} output`);
    return JSON.parse(stdout.slice(start));
}

function listUserKeys(local) {
    const stdout = runWrangler(['kv', 'key', 'list', '--prefix', USER_PREFIX, ...locationArgs(local)]);
    const keys = parseJsonOutput(stdout, 'kv key list');
    if (!Array.isArray(keys)) throw new Error('Expected kv key list to return an array');
    return keys.map(entry => entry.name).filter(name => typeof name === 'string');
}

function bulkGetUsers(keys, local) {
    /** @type {Record<string, string | null>} */
    const bulk = {};
    const dir = mkdtempSync(path.join(tmpdir(), 'list-accounts-'));
    try {
        for (let i = 0; i < keys.length; i += BULK_GET_LIMIT) {
            const chunk = keys.slice(i, i + BULK_GET_LIMIT);
            const file = path.join(dir, `keys-${i}.json`);
            writeFileSync(file, JSON.stringify(chunk));
            const stdout = runWrangler(['kv', 'bulk', 'get', file, ...locationArgs(local)]);
            Object.assign(bulk, parseJsonOutput(stdout, 'kv bulk get'));
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
    return bulk;
}

function printHelp() {
    console.log(`List Platform Accounts from AUTH_KV.

Usage:
  npm run list:accounts
  npm run list:accounts -- --json
  npm run --silent list:accounts -- --json
  npm run list:accounts -- --local

Defaults to production (remote) KV. Pass --local to read .wrangler/local-sso.
Use --silent when piping --json so npm banners stay off stdout.
Output includes emails; keep it private.`);
}

function main(argv) {
    const opts = parseArgs(argv);
    if (opts.help) {
        printHelp();
        return;
    }

    const keys = listUserKeys(opts.local);
    const users = keys.length === 0 ? [] : parseBulkGetUsers(bulkGetUsers(keys, opts.local));
    if (opts.json) {
        console.log(JSON.stringify(users, null, 2));
        return;
    }
    console.log(formatAccountsTable(users));
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
    try {
        main(process.argv.slice(2));
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exit(1);
    }
}
