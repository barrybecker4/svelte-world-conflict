/**
 * Chunk SRD text and write chunks for local hydration + Vectorize upload.
 *
 *   npm run ingest:srd              # full SRD if raw/srd-5.2.md exists, else sample.md
 *   npm run ingest:srd -- --dev     # force sample.md → committed chunks.json
 *   npm run embed:srd               # Workers AI embeddings (requires CLOUDFLARE_API_TOKEN)
 *   npm run upload:srd              # shard + wrangler vectorize insert
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { chunkText, chunkMarkdownSrd, type SrdChunk } from './lib/chunkText';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const srdDataRoot = join(root, '../dnd-game-core/data/srd');
const rawDir = join(srdDataRoot, 'raw');
const srd52Path = join(rawDir, 'srd-5.2.md');
const srdPath = join(rawDir, 'srd.md');
const samplePath = join(rawDir, 'sample.md');
const chunksPath = join(srdDataRoot, 'chunks.json');
const chunksFullPath = join(srdDataRoot, 'chunks.full.json');
const ndjsonPath = join(__dirname, 'srd-vectorize.ndjson');

interface SourceSelection {
    path: string;
    label: string;
    fullIngest: boolean;
}

function resolveSource(devOnly: boolean): SourceSelection {
    if (devOnly) {
        if (!existsSync(samplePath)) {
            throw new Error(`--dev requires ${samplePath}`);
        }
        return { path: samplePath, label: 'sample.md', fullIngest: false };
    }
    if (existsSync(srd52Path)) {
        return { path: srd52Path, label: 'srd-5.2.md', fullIngest: true };
    }
    if (existsSync(srdPath)) {
        return { path: srdPath, label: 'srd.md', fullIngest: true };
    }
    if (existsSync(samplePath)) {
        return { path: samplePath, label: 'sample.md', fullIngest: false };
    }
    if (existsSync(chunksPath)) {
        const existing = JSON.parse(readFileSync(chunksPath, 'utf8')) as SrdChunk[];
        console.log(`No SRD source found; using existing ${existing.length} chunks from chunks.json`);
        return { path: '', label: 'chunks.json', fullIngest: false };
    }
    throw new Error(
        `No SRD source found. Add ${srd52Path}, ${srdPath}, or ${samplePath}`
    );
}

function buildChunks(source: SourceSelection): SrdChunk[] {
    if (source.path === '') {
        return JSON.parse(readFileSync(chunksPath, 'utf8')) as SrdChunk[];
    }
    const text = readFileSync(source.path, 'utf8');
    const chunks = source.fullIngest
        ? chunkMarkdownSrd(text, 'SRD 5.2')
        : chunkText(text, 'SRD');
    const totalChars = chunks.reduce((n, c) => n + c.text.length, 0);
    console.log(
        `Chunked ${source.label}: ${chunks.length} chunks, ${totalChars} chars`
    );
    return chunks;
}

function writeChunkOutputs(chunks: SrdChunk[], source: SourceSelection): void {
    if (source.path !== '' && source.fullIngest) {
        writeFileSync(chunksFullPath, JSON.stringify(chunks, null, 4));
        console.log(`Wrote ${chunks.length} chunks to chunks.full.json (gitignored)`);
    } else if (source.path !== '' && !source.fullIngest) {
        writeFileSync(chunksPath, JSON.stringify(chunks, null, 4));
        console.log(`Wrote ${chunks.length} chunks to chunks.json (from ${source.label})`);
    }
}

function toNdjsonLine(c: SrdChunk): string {
    return JSON.stringify({
        id: c.id,
        values: [] as number[],
        metadata: { source: c.source, section: c.section, text: c.text }
    });
}

function main(): void {
    const devOnly = process.argv.includes('--dev');
    const source = resolveSource(devOnly);
    const chunks = buildChunks(source);
    writeChunkOutputs(chunks, source);
    writeFileSync(ndjsonPath, chunks.map(toNdjsonLine).join('\n') + '\n');
    console.log(
        `Wrote ${chunks.length} lines to srd-vectorize.ndjson (run npm run embed:srd before upload:srd)`
    );
}

main();
