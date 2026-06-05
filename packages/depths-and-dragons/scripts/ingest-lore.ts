/**
 * Chunk scenario lore markdown and write per-pack chunks.json + lore-vectorize.ndjson.
 *
 *   npm run ingest:lore -w depths-and-dragons
 *   npm run embed:lore -w depths-and-dragons
 *   wrangler vectorize insert dnd-lore-index --file=packages/depths-and-dragons/scripts/lore-vectorize.ndjson
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { chunkLoreText, type LoreChunk } from './lib/chunkText';
import { gameCoreDataRoot, loadScenarioCatalog, scenarioIds } from './lib/scenarioCatalog';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const dataRoot = gameCoreDataRoot(__dirname);
const loreRoot = join(root, '../dnd-game-core/data/lore');
const ndjsonPath = join(__dirname, 'lore-vectorize.ndjson');

function loadPackChunks(packId: string): LoreChunk[] {
    const rawPath = join(loreRoot, packId, 'raw', 'lore.md');
    if (!existsSync(rawPath)) {
        const chunksPath = join(loreRoot, packId, 'chunks.json');
        if (existsSync(chunksPath)) {
            return JSON.parse(readFileSync(chunksPath, 'utf8')) as LoreChunk[];
        }
        throw new Error(`No lore source: ${rawPath}`);
    }
    const text = readFileSync(rawPath, 'utf8');
    const chunks = chunkLoreText(text, packId);
    const chunksPath = join(loreRoot, packId, 'chunks.json');
    writeFileSync(chunksPath, JSON.stringify(chunks, null, 4));
    console.log(`Wrote ${chunks.length} chunks to ${packId}/chunks.json`);
    return chunks;
}

function toNdjsonLine(c: LoreChunk): string {
    return JSON.stringify({
        id: c.id,
        values: [] as number[],
        metadata: { lorePackId: c.lorePackId, section: c.section, text: c.text }
    });
}

function main(): void {
    const catalog = loadScenarioCatalog(dataRoot);
    const all: LoreChunk[] = [];
    for (const packId of scenarioIds(catalog)) {
        all.push(...loadPackChunks(packId));
    }
    writeFileSync(ndjsonPath, all.map(toNdjsonLine).join('\n') + '\n');
    console.log(`Wrote ${all.length} lines to lore-vectorize.ndjson`);
}

main();
