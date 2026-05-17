/**
 * Chunk SRD text and write chunks.json for local hydration.
 * Vectorize insert: run manually after creating index:
 *   wrangler vectorize create dnd-rules-index --dimensions=1024 --metric=cosine
 *   npm run embed:srd   # Workers AI embeddings (requires CLOUDFLARE_API_TOKEN)
 *   wrangler vectorize insert dnd-rules-index --file=scripts/srd-vectorize.ndjson
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const rawDir = join(root, 'src/lib/data/srd/raw');
const chunksPath = join(root, 'src/lib/data/srd/chunks.json');
const ndjsonPath = join(__dirname, 'srd-vectorize.ndjson');

interface Chunk {
    id: string;
    source: string;
    section: string;
    text: string;
}

function loadRawText(): string {
    const sample = join(rawDir, 'sample.md');
    if (existsSync(sample)) return readFileSync(sample, 'utf8');
    return readFileSync(chunksPath, 'utf8');
}

function chunkText(text: string, source: string): Chunk[] {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > 40);
    const chunks: Chunk[] = [];
    let i = 0;
    for (const p of paragraphs) {
        chunks.push({
            id: `srd-chunk-${i++}`,
            source,
            section: p.slice(0, 60).replace(/\n/g, ' '),
            text: p.trim().slice(0, 2000)
        });
    }
    return chunks;
}

function main() {
    let chunks: Chunk[];
    if (existsSync(chunksPath) && !existsSync(join(rawDir, 'sample.md'))) {
        chunks = JSON.parse(readFileSync(chunksPath, 'utf8'));
        console.log(`Using existing ${chunks.length} chunks from chunks.json`);
    } else {
        const raw = existsSync(join(rawDir, 'sample.md'))
            ? readFileSync(join(rawDir, 'sample.md'), 'utf8')
            : '';
        chunks =
            raw.length > 0
                ? chunkText(raw, 'SRD')
                : (JSON.parse(readFileSync(chunksPath, 'utf8')) as Chunk[]);
        writeFileSync(chunksPath, JSON.stringify(chunks, null, 4));
        console.log(`Wrote ${chunks.length} chunks to chunks.json`);
    }

    const lines = chunks.map((c) =>
        JSON.stringify({
            id: c.id,
            values: [],
            metadata: { source: c.source, section: c.section, text: c.text }
        })
    );
    writeFileSync(ndjsonPath, lines.join('\n'));
    console.log(`Wrote ${lines.length} lines to srd-vectorize.ndjson (run npm run embed:srd before vectorize insert)`);
}

main();
