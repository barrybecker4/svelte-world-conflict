/**
 * Builds static/maps/parchment-tileset.webp from procedural SVG tiles.
 * Re-run after changing scripts/lib/parchmentTileSvgs.ts:
 *   npm run generate:map-tileset -w depths-and-dragons
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
    PARCHMENT_TILE_COLS,
    PARCHMENT_TILE_PX,
    PARCHMENT_TILE_ROWS,
    PARCHMENT_TILE_SVGS
} from './lib/parchmentTileSvgs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '../static/maps');

async function main(): Promise<void> {
    const expected = PARCHMENT_TILE_COLS * PARCHMENT_TILE_ROWS;
    if (PARCHMENT_TILE_SVGS.length !== expected) {
        throw new Error(`Expected ${expected} tile SVGs, got ${PARCHMENT_TILE_SVGS.length}`);
    }

    const sheetW = PARCHMENT_TILE_COLS * PARCHMENT_TILE_PX;
    const sheetH = PARCHMENT_TILE_ROWS * PARCHMENT_TILE_PX;

    const composites: sharp.OverlayOptions[] = [];
    for (let i = 0; i < PARCHMENT_TILE_SVGS.length; i++) {
        const col = i % PARCHMENT_TILE_COLS;
        const row = Math.floor(i / PARCHMENT_TILE_COLS);
        const tileBuf = await sharp(Buffer.from(PARCHMENT_TILE_SVGS[i]))
            .resize(PARCHMENT_TILE_PX, PARCHMENT_TILE_PX)
            .png()
            .toBuffer();
        composites.push({
            input: tileBuf,
            left: col * PARCHMENT_TILE_PX,
            top: row * PARCHMENT_TILE_PX
        });
    }

    const png = await sharp({
        create: {
            width: sheetW,
            height: sheetH,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 }
        }
    })
        .composite(composites)
        .png()
        .toBuffer();

    const webp = await sharp(png).webp({ quality: 88 }).toBuffer();

    await mkdir(OUT_DIR, { recursive: true });
    const webpPath = join(OUT_DIR, 'parchment-tileset.webp');
    await writeFile(webpPath, webp);
    console.log(`Wrote ${webpPath} (${sheetW}×${sheetH})`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
