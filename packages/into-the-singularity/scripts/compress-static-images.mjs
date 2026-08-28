#!/usr/bin/env node
/**
 * Compress Into the Singularity static dialog art (events / policy / tech).
 *
 * Many files were stored as huge PNG blobs under `.jpg` names (~7 MB @ 2816×1536).
 * Re-encode as real JPEG, capped width, for faster Pages clones and page loads.
 *
 * Usage (from repo root or this package):
 *   node packages/into-the-singularity/scripts/compress-static-images.mjs
 *   npm run compress:images -w into-the-singularity
 *   npm run compress:images -w into-the-singularity -- --dry-run
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, '..');
const staticRoot = path.join(packageRoot, 'static');

/** Dialog / hover UI tops out ~640–800 CSS px; 1600 keeps retina headroom. */
const MAX_WIDTH = 1600;
const JPEG_QUALITY = 82;
/** Skip rewrite when already small enough (bytes) and not oversized on disk. */
const MIN_BYTES_TO_TOUCH = 350_000;

const TARGET_DIRS = [
    path.join(staticRoot, 'events'),
    path.join(staticRoot, 'policy'),
    path.join(staticRoot, 'images')
];

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

const dryRun = process.argv.includes('--dry-run');

function walk(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walk(full, out);
        } else if (IMAGE_EXT.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

function formatBytes(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function compressOne(filePath) {
    const before = fs.statSync(filePath).size;
    if (before < MIN_BYTES_TO_TOUCH) {
        return { filePath, before, after: before, skipped: true, reason: 'already-small' };
    }

    const image = sharp(filePath, { failOn: 'none' });
    const meta = await image.metadata();
    const width = meta.width ?? 0;
    const needsResize = width > MAX_WIDTH;

    let pipeline = sharp(filePath, { failOn: 'none' }).rotate();
    if (needsResize) {
        pipeline = pipeline.resize({
            width: MAX_WIDTH,
            withoutEnlargement: true,
            fit: 'inside'
        });
    }

    // Keep filename extension (.jpg) — game code and Vitest expect .jpg paths.
    const outExt = path.extname(filePath).toLowerCase();
    const asJpeg = outExt === '.jpg' || outExt === '.jpeg' || meta.format === 'png' || meta.format === 'webp';

    let buffer;
    if (asJpeg || outExt === '.jpg' || outExt === '.jpeg') {
        buffer = await pipeline
            .jpeg({
                quality: JPEG_QUALITY,
                mozjpeg: true,
                chromaSubsampling: '4:2:0'
            })
            .toBuffer();
    } else if (outExt === '.png') {
        buffer = await pipeline.png({ compressionLevel: 9, palette: false }).toBuffer();
    } else if (outExt === '.webp') {
        buffer = await pipeline.webp({ quality: JPEG_QUALITY }).toBuffer();
    } else {
        return { filePath, before, after: before, skipped: true, reason: 'unsupported' };
    }

    // Never write a larger file
    if (buffer.length >= before) {
        return { filePath, before, after: before, skipped: true, reason: 'no-gain' };
    }

    if (!dryRun) {
        fs.writeFileSync(filePath, buffer);
    }

    return {
        filePath,
        before,
        after: buffer.length,
        skipped: false,
        resized: needsResize,
        formatWas: meta.format,
        width
    };
}

async function main() {
    const files = TARGET_DIRS.flatMap(d => walk(d));
    console.log(
        `Compressing ${files.length} images under static/{events,policy,images}` +
            (dryRun ? ' (dry-run)' : '') +
            ` — maxWidth=${MAX_WIDTH}, jpeg q=${JPEG_QUALITY}`
    );

    let saved = 0;
    let touched = 0;
    let skipped = 0;
    let beforeTotal = 0;
    let afterTotal = 0;

    for (const file of files) {
        const result = await compressOne(file);
        beforeTotal += result.before;
        afterTotal += result.after ?? result.before;
        if (result.skipped) {
            skipped += 1;
            continue;
        }
        touched += 1;
        saved += result.before - result.after;
        const rel = path.relative(packageRoot, result.filePath);
        console.log(
            `${dryRun ? 'would ' : ''}compress ${rel}: ${formatBytes(result.before)} → ${formatBytes(result.after)}` +
                (result.resized ? ` (resize ${result.width}→≤${MAX_WIDTH})` : '') +
                (result.formatWas && result.formatWas !== 'jpeg' ? ` [was ${result.formatWas}]` : '')
        );
    }

    console.log('---');
    console.log(`touched=${touched} skipped=${skipped}`);
    console.log(
        `total ${formatBytes(beforeTotal)} → ${formatBytes(afterTotal)} (saved ${formatBytes(saved)})`
    );
    if (dryRun) {
        console.log('Re-run without --dry-run to write files.');
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
