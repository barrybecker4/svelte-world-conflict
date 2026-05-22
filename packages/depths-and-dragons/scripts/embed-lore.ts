/**
 * Fill lore-vectorize.ndjson with Workers AI embeddings (@cf/baai/bge-m3, 1024 dims).
 *
 *   npm run ingest:lore -w depths-and-dragons
 *   CLOUDFLARE_API_TOKEN=... npm run embed:lore -w depths-and-dragons
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ndjsonPath = join(__dirname, 'lore-vectorize.ndjson');
const EMBED_MODEL = '@cf/baai/bge-m3';
const EXPECTED_DIMS = 1024;
const BATCH_SIZE = 8;

interface NdjsonRow {
    id: string;
    values: number[];
    metadata: { lorePackId: string; section: string; text: string };
}

function resolveAccountId(): string {
    const id = process.env.CLOUDFLARE_ACCOUNT_ID ?? process.env.CF_ACCOUNT_ID;
    if (id) return id;
    const out = execSync('npx wrangler whoami', {
        encoding: 'utf8',
        cwd: join(__dirname, '../../..')
    });
    const m = out.match(/[a-f0-9]{32}/);
    if (!m) throw new Error('Set CLOUDFLARE_ACCOUNT_ID or run wrangler login');
    return m[0];
}

function resolveApiToken(): string {
    const t =
        process.env.CLOUDFLARE_API_TOKEN ??
        process.env.CF_API_TOKEN ??
        process.env.CLOUDFLARE_AUTH_TOKEN;
    if (!t) {
        throw new Error('Set CLOUDFLARE_API_TOKEN (Workers AI Read)');
    }
    return t;
}

async function main() {
    const rows: NdjsonRow[] = readFileSync(ndjsonPath, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as NdjsonRow);

    const account = resolveAccountId();
    const token = resolveApiToken();
    const url = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${EMBED_MODEL}`;

    console.log(`Embedding ${rows.length} lore chunks...`);
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ text: batch.map((r) => r.metadata.text) })
        });
        if (!res.ok) throw new Error(`Embed failed: ${await res.text()}`);
        const json = (await res.json()) as { result?: { data?: number[][] } };
        const vectors = json.result?.data;
        if (!vectors || vectors.length !== batch.length) {
            throw new Error('Unexpected embed response');
        }
        for (let j = 0; j < batch.length; j++) {
            batch[j]!.values = vectors[j]!;
        }
        console.log(`  ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
    }
    writeFileSync(ndjsonPath, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    console.log(`Wrote ${ndjsonPath}`);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
