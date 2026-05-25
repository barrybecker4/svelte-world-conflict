/**
 * Shard srd-vectorize.ndjson and upload to Cloudflare Vectorize.
 *
 *   npm run embed:srd -w depths-and-dragons   # first
 *   npm run upload:srd -w depths-and-dragons
 *
 * Requires wrangler login. Shards at 5000 vectors per file (Cloudflare limit).
 */
import { readFileSync, writeFileSync, unlinkSync, readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ndjsonPath = join(__dirname, 'srd-vectorize.ndjson');
const INDEX_NAME = 'dnd-rules-index';
const SHARD_SIZE = 5000;
const repoRoot = join(__dirname, '../../..');

function readLines(path: string): string[] {
    return readFileSync(path, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean);
}

function cleanOldShards(): void {
    for (const name of readdirSync(__dirname)) {
        if (/^srd-vectorize-\d+\.ndjson$/.test(name)) {
            unlinkSync(join(__dirname, name));
        }
    }
}

function writeShards(lines: string[]): string[] {
    const paths: string[] = [];
    for (let i = 0; i < lines.length; i += SHARD_SIZE) {
        const shardIndex = String(Math.floor(i / SHARD_SIZE) + 1).padStart(3, '0');
        const shardPath = join(__dirname, `srd-vectorize-${shardIndex}.ndjson`);
        writeFileSync(shardPath, lines.slice(i, i + SHARD_SIZE).join('\n') + '\n');
        paths.push(shardPath);
    }
    return paths;
}

function insertShard(shardPath: string): void {
    const rel = shardPath.replace(`${repoRoot}/`, '');
    console.log(`Inserting ${rel}...`);
    execSync(`npx wrangler vectorize insert ${INDEX_NAME} --file=${shardPath}`, {
        cwd: repoRoot,
        stdio: 'inherit'
    });
}

function main(): void {
    if (!existsSync(ndjsonPath)) {
        throw new Error(`Missing ${ndjsonPath}. Run npm run ingest:srd and embed:srd first.`);
    }
    const lines = readLines(ndjsonPath);
    if (lines.length === 0) {
        throw new Error('srd-vectorize.ndjson is empty');
    }
    const first = JSON.parse(lines[0]!) as { values?: number[] };
    if (!first.values?.length) {
        throw new Error('Vectors are empty. Run npm run embed:srd before upload:srd.');
    }

    cleanOldShards();
    const shards = writeShards(lines);
    console.log(`Uploading ${lines.length} vectors in ${shards.length} shard(s) to ${INDEX_NAME}...`);
    for (const shard of shards) {
        insertShard(shard);
    }
    console.log('Upload complete.');
}

main();
