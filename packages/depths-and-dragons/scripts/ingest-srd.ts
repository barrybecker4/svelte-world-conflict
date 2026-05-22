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
import { chunkText, type SrdChunk } from './lib/chunkText';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const samplePath = join(root, 'src/lib/data/srd/raw/sample.md');
const chunksPath = join(root, 'src/lib/data/srd/chunks.json');
const ndjsonPath = join(__dirname, 'srd-vectorize.ndjson');

function loadOrBuildChunks(): SrdChunk[] {
    if (existsSync(samplePath)) {
        const next = chunkText(readFileSync(samplePath, 'utf8'), 'SRD');
        writeFileSync(chunksPath, JSON.stringify(next, null, 4));
        console.log(`Wrote ${next.length} chunks to chunks.json (from sample.md)`);
        return next;
    }
    if (!existsSync(chunksPath)) {
        throw new Error(`No SRD source found: ${samplePath} or ${chunksPath} must exist`);
    }
    const existing = JSON.parse(readFileSync(chunksPath, 'utf8')) as SrdChunk[];
    console.log(`Using existing ${existing.length} chunks from chunks.json`);
    return existing;
}

function toNdjsonLine(c: SrdChunk): string {
    return JSON.stringify({
        id: c.id,
        values: [] as number[],
        metadata: { source: c.source, section: c.section, text: c.text }
    });
}

function main(): void {
    const chunks = loadOrBuildChunks();
    writeFileSync(ndjsonPath, chunks.map(toNdjsonLine).join('\n'));
    console.log(
        `Wrote ${chunks.length} lines to srd-vectorize.ndjson (run npm run embed:srd before vectorize insert)`
    );
}

main();
