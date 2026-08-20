#!/usr/bin/env node
/**
 * Cross-project Cloudflare Pages build status (queued / building / recent failures).
 *
 * Auth (first match wins):
 *   1. CLOUDFLARE_API_TOKEN
 *   2. oauth_token in wrangler config (from `wrangler login`)
 *
 * Account (first match wins):
 *   1. CLOUDFLARE_ACCOUNT_ID
 *   2. First account from GET /accounts
 *
 * Usage:
 *   node scripts/pages-build-status.mjs
 *   npm run pages:build-status
 *   npm run pages:build-status -- --fail-hours 48 --stuck-minutes 30
 *   npm run pages:build-status -- --json
 */
import { homedir, platform } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const API = 'https://api.cloudflare.com/client/v4';
/** Pages list endpoints reject per_page > 10. */
const PAGE_SIZE = 10;

function parseArgs(argv) {
    const opts = {
        failHours: 24,
        stuckMinutes: 30,
        deployLimit: 10,
        json: false,
        help: false
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--help' || a === '-h') opts.help = true;
        else if (a === '--json') opts.json = true;
        else if (a === '--fail-hours') opts.failHours = Number(argv[++i]);
        else if (a === '--stuck-minutes') opts.stuckMinutes = Number(argv[++i]);
        else if (a === '--deploy-limit') opts.deployLimit = Number(argv[++i]);
        else throw new Error(`Unknown argument: ${a}`);
    }
    if (!Number.isFinite(opts.failHours) || opts.failHours <= 0) {
        throw new Error('--fail-hours must be a positive number');
    }
    if (!Number.isFinite(opts.stuckMinutes) || opts.stuckMinutes <= 0) {
        throw new Error('--stuck-minutes must be a positive number');
    }
    if (!Number.isFinite(opts.deployLimit) || opts.deployLimit < 1 || opts.deployLimit > 10) {
        throw new Error('--deploy-limit must be 1–10 (Pages API max per_page)');
    }
    return opts;
}

function wranglerConfigPaths() {
    const home = homedir();
    const paths = [
        process.env.WRANGLER_CONFIG,
        path.join(home, 'Library/Preferences/.wrangler/config/default.toml'),
        path.join(home, '.config/.wrangler/config/default.toml'),
        path.join(home, '.wrangler/config/default.toml')
    ];
    if (platform() === 'win32' && process.env.APPDATA) {
        paths.push(path.join(process.env.APPDATA, '.wrangler/config/default.toml'));
    }
    return paths.filter(Boolean);
}

function readWranglerOauthToken() {
    for (const p of wranglerConfigPaths()) {
        if (!existsSync(p)) continue;
        const text = readFileSync(p, 'utf8');
        const m = text.match(/^\s*oauth_token\s*=\s*"([^"]+)"/m);
        if (m) return m[1];
    }
    return null;
}

function resolveToken() {
    const fromEnv = process.env.CLOUDFLARE_API_TOKEN?.trim();
    if (fromEnv) return fromEnv;
    const fromWrangler = readWranglerOauthToken();
    if (fromWrangler) return fromWrangler;
    throw new Error(
        'No Cloudflare credentials. Set CLOUDFLARE_API_TOKEN or run `npx wrangler login`.'
    );
}

function parseIso(iso) {
    if (!iso) return null;
    let s = iso.replace('Z', '+00:00');
    const m = s.match(/^(.*T\d{2}:\d{2}:\d{2})\.(\d+)([+-].*)$/);
    if (m) {
        const frac = (m[2] + '000000').slice(0, 6);
        s = `${m[1]}.${frac}${m[3]}`;
    }
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : null;
}

function ageMs(iso, now = Date.now()) {
    const t = parseIso(iso);
    return t == null ? null : now - t;
}

function formatAge(ms) {
    if (ms == null) return '?';
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    const remMin = min % 60;
    if (hr < 48) return remMin ? `${hr}h ${remMin}m` : `${hr}h`;
    const days = Math.floor(hr / 24);
    return `${days}d ${hr % 24}h`;
}

async function api(token, pathSuffix) {
    const res = await fetch(`${API}${pathSuffix}`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false) {
        const msg =
            body?.errors?.map(e => e.message).join('; ') ||
            `${res.status} ${res.statusText}`;
        throw new Error(`${pathSuffix}: ${msg}`);
    }
    return body;
}

async function resolveAccountId(token) {
    const fromEnv = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    if (fromEnv) return fromEnv;
    const data = await api(token, '/accounts?per_page=50');
    const accounts = data.result ?? [];
    if (accounts.length === 0) throw new Error('No Cloudflare accounts visible to this token');
    if (accounts.length > 1) {
        console.error(
            `Multiple accounts found; using "${accounts[0].name}" (${accounts[0].id}). Set CLOUDFLARE_ACCOUNT_ID to override.`
        );
    }
    return accounts[0].id;
}

async function listAllProjects(token, accountId) {
    const projects = [];
    let page = 1;
    for (;;) {
        const data = await api(
            token,
            `/accounts/${accountId}/pages/projects?per_page=${PAGE_SIZE}&page=${page}`
        );
        const batch = data.result ?? [];
        projects.push(...batch);
        const totalPages = data.result_info?.total_pages ?? 1;
        if (page >= totalPages || batch.length === 0) break;
        page += 1;
    }
    return projects;
}

async function listDeployments(token, accountId, projectName, limit) {
    const enc = encodeURIComponent(projectName);
    const data = await api(
        token,
        `/accounts/${accountId}/pages/projects/${enc}/deployments?per_page=${limit}`
    );
    return data.result ?? [];
}

function dashUrl(accountId, project, deploymentId) {
    return `https://dash.cloudflare.com/${accountId}/pages/view/${project}/${deploymentId}`;
}

function summarizeDeployment(d, project, accountId, now) {
    const stage = d.latest_stage ?? {};
    const meta = d.deployment_trigger?.metadata ?? {};
    const created = d.created_on;
    return {
        project,
        id: d.id,
        shortId: d.short_id,
        env: d.environment,
        stage: stage.name,
        status: stage.status,
        skipped: Boolean(d.is_skipped),
        skipReason: d.skip_reason ?? null,
        createdOn: created,
        ageMs: ageMs(created, now),
        age: formatAge(ageMs(created, now)),
        branch: meta.branch ?? null,
        commit: meta.commit_hash ? String(meta.commit_hash).slice(0, 7) : null,
        commitMessage: meta.commit_message
            ? String(meta.commit_message).replace(/\s+/g, ' ').slice(0, 80)
            : null,
        url: dashUrl(accountId, project, d.id)
    };
}

function isInFlight(row) {
    if (row.skipped) return false;
    if (row.status !== 'active') return false;
    return row.stage === 'queued' || row.stage === 'build' || row.stage === 'initialize' || row.stage === 'clone_repo' || row.stage === 'deploy';
}

function isRecentFailure(row, failHours, now) {
    if (row.skipped) return false;
    if (row.status !== 'failure') return false;
    const ms = row.ageMs ?? ageMs(row.createdOn, now);
    return ms != null && ms <= failHours * 3600_000;
}

function printTable(title, rows, { stuckMinutes = null } = {}) {
    console.log(`\n=== ${title} (${rows.length}) ===`);
    if (rows.length === 0) {
        console.log('(none)');
        return;
    }
    const stuckMs = stuckMinutes != null ? stuckMinutes * 60_000 : null;
    for (const r of rows) {
        const stuck =
            stuckMs != null && r.ageMs != null && r.ageMs >= stuckMs ? ' STUCK?' : '';
        console.log(
            `${r.age.padStart(8)}  ${r.project.padEnd(24)}  ${(r.stage + '/' + r.status).padEnd(18)}  ${(r.env ?? '').padEnd(10)}  ${(r.commit ?? '').padEnd(7)}  ${r.shortId ?? ''}${stuck}`
        );
        if (r.commitMessage) console.log(`${''.padStart(10)}${r.commitMessage}`);
        console.log(`${''.padStart(10)}${r.url}`);
    }
}

function printHelp() {
    console.log(`Usage: node scripts/pages-build-status.mjs [options]

Options:
  --fail-hours <n>       Include failures newer than this (default: 24)
  --stuck-minutes <n>    Mark in-flight builds older than this as STUCK? (default: 30)
  --deploy-limit <n>     Deployments fetched per project, 1–10 (default: 10)
  --json                 Machine-readable output
  -h, --help             Show help

Auth: CLOUDFLARE_API_TOKEN or wrangler login oauth token
Account: CLOUDFLARE_ACCOUNT_ID or first account from the API`);
}

async function mapPool(items, concurrency, fn) {
    const results = new Array(items.length);
    let next = 0;
    async function worker() {
        for (;;) {
            const i = next++;
            if (i >= items.length) return;
            results[i] = await fn(items[i], i);
        }
    }
    const n = Math.min(concurrency, items.length || 1);
    await Promise.all(Array.from({ length: n }, () => worker()));
    return results;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        printHelp();
        return;
    }

    const token = resolveToken();
    const accountId = await resolveAccountId(token);
    const now = Date.now();
    const projects = await listAllProjects(token, accountId);

    const perProject = await mapPool(projects, 6, async p => {
        const name = p.name;
        try {
            const deployments = await listDeployments(token, accountId, name, opts.deployLimit);
            return {
                project: name,
                rows: deployments.map(d => summarizeDeployment(d, name, accountId, now))
            };
        } catch (err) {
            return { project: name, error: err instanceof Error ? err.message : String(err), rows: [] };
        }
    });

    const errors = perProject.filter(p => p.error);
    const allRows = perProject.flatMap(p => p.rows);
    const inFlight = allRows
        .filter(isInFlight)
        .sort((a, b) => (b.ageMs ?? 0) - (a.ageMs ?? 0));
    const failures = allRows
        .filter(r => isRecentFailure(r, opts.failHours, now))
        .sort((a, b) => (b.ageMs ?? 0) - (a.ageMs ?? 0));
    const stuck = inFlight.filter(r => (r.ageMs ?? 0) >= opts.stuckMinutes * 60_000);

    if (opts.json) {
        console.log(
            JSON.stringify(
                {
                    accountId,
                    scannedAt: new Date(now).toISOString(),
                    projectCount: projects.length,
                    stuckMinutes: opts.stuckMinutes,
                    failHours: opts.failHours,
                    inFlight,
                    stuck,
                    failures,
                    errors: errors.map(e => ({ project: e.project, error: e.error }))
                },
                null,
                2
            )
        );
        return;
    }

    console.log(`Pages build status — ${projects.length} projects — account ${accountId}`);
    console.log(`Scanned ${new Date(now).toISOString()} (fail window ${opts.failHours}h, stuck ≥ ${opts.stuckMinutes}m)`);

    if (errors.length) {
        console.log(`\n=== PROJECT ERRORS (${errors.length}) ===`);
        for (const e of errors) console.log(`  ${e.project}: ${e.error}`);
    }

    printTable('IN-FLIGHT (queued|initialize|clone_repo|build|deploy + active)', inFlight, {
        stuckMinutes: opts.stuckMinutes
    });
    printTable(`RECENT FAILURES (last ${opts.failHours}h)`, failures);

    console.log(
        `\nSummary: ${inFlight.length} in-flight (${stuck.length} ≥ ${opts.stuckMinutes}m), ${failures.length} failures in ${opts.failHours}h`
    );
}

main().catch(err => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
});
