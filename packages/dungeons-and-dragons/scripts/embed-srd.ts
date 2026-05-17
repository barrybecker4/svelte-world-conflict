/**
 * Fill srd-vectorize.ndjson with Workers AI embeddings (@cf/baai/bge-m3, 1024 dims).
 *
 * Requires CLOUDFLARE_API_TOKEN (Workers AI Read). Account id from CLOUDFLARE_ACCOUNT_ID
 * or `wrangler whoami`.
 *
 *   npm run ingest:srd -w dungeons-and-dragons
 *   CLOUDFLARE_API_TOKEN=... npm run embed:srd -w dungeons-and-dragons
 *   npx wrangler vectorize insert dnd-rules-index --file=packages/dungeons-and-dragons/scripts/srd-vectorize.ndjson
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ndjsonPath = join(__dirname, 'srd-vectorize.ndjson');
const EMBED_MODEL = '@cf/baai/bge-m3';
const EXPECTED_DIMS = 1024;
const BATCH_SIZE = 8;

interface NdjsonRow {
    id: string;
    values: number[];
    metadata: { source: string; section: string; text: string };
}

function accountId(): string {
    const id = process.env.CLOUDFLARE_ACCOUNT_ID ?? process.env.CF_ACCOUNT_ID;
    if (id) return id;
    const out = execSync('npx wrangler whoami', { encoding: 'utf8', cwd: join(__dirname, '../../..') });
    const m = out.match(/[a-f0-9]{32}/);
    if (m) return m[0];
    throw new Error('Set CLOUDFLARE_ACCOUNT_ID or run wrangler login');
}

function apiToken(): string {
    const t =
        process.env.CLOUDFLARE_API_TOKEN ??
        process.env.CF_API_TOKEN ??
        process.env.CLOUDFLARE_AUTH_TOKEN;
    if (!t) {
        throw new Error(
            'Set CLOUDFLARE_API_TOKEN (Workers AI Read). Create one: Workers AI dashboard → Use REST API'
        );
    }
    return t;
}

async function embedBatch(texts: string[]): Promise<number[][]> {
    const account = accountId();
    const res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${EMBED_MODEL}`,
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiToken()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ text: texts })
        }
    );
    if (!res.ok) {
        const body = await res.text();
        throw new Error(`Workers AI embed failed (${res.status}): ${body}`);
    }
    const json = (await res.json()) as { result?: { data?: number[][] }; success?: boolean };
    const data = json.result?.data;
    if (!data?.length) throw new Error('Workers AI returned no embeddings');
    for (const vec of data) {
        if (vec.length !== EXPECTED_DIMS) {
            throw new Error(`Expected ${EXPECTED_DIMS} dimensions, got ${vec.length}`);
        }
    }
    return data;
}

async function main() {
    const rows: NdjsonRow[] = readFileSync(ndjsonPath, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as NdjsonRow);

    console.log(`Embedding ${rows.length} chunks with ${EMBED_MODEL}...`);

    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const texts = batch.map((r) => r.metadata.text);
        const vectors = await embedBatch(texts);
        for (let j = 0; j < batch.length; j++) {
            batch[j].values = vectors[j];
        }
        console.log(`  ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
    }

    writeFileSync(
        ndjsonPath,
        rows.map((r) => JSON.stringify(r)).join('\n') + '\n'
    );
    console.log(`Wrote ${ndjsonPath} with ${EXPECTED_DIMS}-dim vectors`);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
