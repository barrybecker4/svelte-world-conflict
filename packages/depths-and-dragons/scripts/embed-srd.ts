/**
 * Fill srd-vectorize.ndjson with Workers AI embeddings (@cf/baai/bge-m3, 1024 dims).
 *
 * Requires CLOUDFLARE_API_TOKEN (Workers AI Read). Account id from CLOUDFLARE_ACCOUNT_ID
 * or `wrangler whoami`.
 *
 *   npm run ingest:srd -w depths-and-dragons
 *   CLOUDFLARE_API_TOKEN=... npm run embed:srd -w depths-and-dragons
 *   npx wrangler vectorize insert dnd-rules-index --file=packages/depths-and-dragons/scripts/srd-vectorize.ndjson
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
        throw new Error(
            'Set CLOUDFLARE_API_TOKEN (Workers AI Read). Create one: Workers AI dashboard → Use REST API'
        );
    }
    return t;
}

interface EmbedClient {
    embed(texts: string[]): Promise<number[][]>;
}

function createEmbedClient(): EmbedClient {
    const account = resolveAccountId();
    const token = resolveApiToken();
    const url = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${EMBED_MODEL}`;
    return {
        async embed(texts) {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ text: texts })
            });
            if (!res.ok) {
                const body = await res.text();
                throw new Error(`Workers AI embed failed (${res.status}): ${body}`);
            }
            const json = (await res.json()) as { result?: { data?: number[][] } };
            return validateEmbedResponse(json.result?.data, texts.length);
        }
    };
}

function validateEmbedResponse(
    data: number[][] | undefined,
    expectedCount: number
): number[][] {
    if (!data?.length) throw new Error('Workers AI returned no embeddings');
    if (data.length !== expectedCount) {
        throw new Error(
            `Workers AI returned ${data.length} vectors for ${expectedCount} inputs`
        );
    }
    for (const vec of data) {
        if (vec.length !== EXPECTED_DIMS) {
            throw new Error(`Expected ${EXPECTED_DIMS} dimensions, got ${vec.length}`);
        }
    }
    return data;
}

function readNdjsonRows(path: string): NdjsonRow[] {
    return readFileSync(path, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as NdjsonRow);
}

function writeNdjsonRows(path: string, rows: NdjsonRow[]): void {
    writeFileSync(path, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

async function embedAllRows(rows: NdjsonRow[], client: EmbedClient): Promise<void> {
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const vectors = await client.embed(batch.map((r) => r.metadata.text));
        for (let j = 0; j < batch.length; j++) {
            batch[j]!.values = vectors[j]!;
        }
        console.log(`  ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
    }
}

async function main() {
    const rows = readNdjsonRows(ndjsonPath);
    console.log(`Embedding ${rows.length} chunks with ${EMBED_MODEL}...`);
    await embedAllRows(rows, createEmbedClient());
    writeNdjsonRows(ndjsonPath, rows);
    console.log(`Wrote ${ndjsonPath} with ${EXPECTED_DIMS}-dim vectors`);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
