/**
 * Resizes authored portrait sources to the exact pixel sizes the UI expects:
 * - full.webp → 260×500 (hover preview in CharacterPortrait.svelte)
 * - face.webp → 48×48 (thumbnail). When a full-body source exists, face is always derived from it
 *   (locate skin-toned face region in the upper portrait band, crop a tight square, resize).
 * - If only a face source exists (no full.*), face.webp is resized from that face source (legacy).
 *
 * Looks for face.png / face.jpg / face.jpeg / face.webp and full.* respectively. Reads via buffer
 * before writing so in-place webp works.
 *
 * Usage:
 *   npm run normalize:character-portraits -w depths-and-dragons
 *   npm run normalize:character-portraits -w depths-and-dragons -- --race=Human
 */
import { access, constants, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type ResizeOptions } from 'sharp';
import { allCharacterPortraitCombos } from '@dnd/game-core/character/visuals/characterPortraits';
import { parseRaceFilter } from './lib/parseRaceFilter';
import { fleshCentroid } from './lib/fleshTone';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHAR_DIR = join(__dirname, '../static/characters');

/** Must match CharacterPortrait.svelte max face size (48×48; preview 260×500). */
const FACE = 48;
const FULL_W = 260;
const FULL_H = 500;
/** Upper portrait band searched for a face (fraction of full-body height). */
const HEAD_BAND = 0.38;
/** Within the band, rows scanned for skin-tone centroid (fraction of band height). */
const FACE_ZONE = 0.44;
/** Face crop square side as a fraction of min(full width, band height). */
const FACE_SQUARE = 0.56;
/** Minimum skin-tone samples before trusting the centroid. */
const FLESH_MIN = 400;
/** Floor for the cropped face square in pixels before resizing to FACE. */
const MIN_SIDE = 28;

/** Manual face center when auto-detection fails (fractions of full portrait width/height). */
type FaceCropAnchor = { cx: number; cy: number; side?: number };

const FACE_CROP_ANCHORS: Readonly<Record<string, FaceCropAnchor>> = {
    'human-druid-female': { cx: 0.5, cy: 0.14 },
    'human-monk-female': { cx: 0.45, cy: 0.2 },
    'human-paladin-female': { cx: 0.38, cy: 0.14 },
    'human-ranger-female': { cx: 0.16, cy: 0.15, side: 0.44 },
    'gnome-fighter-male': { cx: 0.5, cy: 0.35 }
};

const FACE_CANDIDATES = ['face.png', 'face.jpg', 'face.jpeg', 'face.webp'] as const;
const FULL_CANDIDATES = ['full.png', 'full.jpg', 'full.jpeg', 'full.webp'] as const;

async function findInput(dir: string, names: readonly string[]): Promise<string | undefined> {
    for (const name of names) {
        const p = join(dir, name);
        try {
            await access(p, constants.R_OK);
            return p;
        } catch {
            /* try next */
        }
    }
    return undefined;
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

async function toSizedWebp(
    input: Buffer,
    width: number,
    height: number,
    position: NonNullable<ResizeOptions['position']>
): Promise<Buffer> {
    return sharp(input)
        .resize(width, height, { fit: 'cover', position })
        .webp({ quality: 82 })
        .toBuffer();
}

async function cropSquareFromCenter(
    input: Buffer,
    W: number,
    maxH: number,
    cx: number,
    cy: number,
    side: number
): Promise<Buffer> {
    const left = clamp(Math.round(cx - side * 0.48), 0, W - side);
    const top = clamp(Math.round(cy - side * 0.38), 0, maxH - side);
    return sharp(input)
        .extract({ left, top, width: side, height: side })
        .resize(FACE, FACE)
        .webp({ quality: 82 })
        .toBuffer();
}

function clampSide(maxSide: number, ratio: number): number {
    return Math.max(MIN_SIDE, Math.min(maxSide, Math.round(maxSide * ratio)));
}

async function faceThumbFromAnchor(
    input: Buffer,
    W: number,
    H: number,
    bandH: number,
    anchor: FaceCropAnchor
): Promise<Buffer> {
    const maxSide = Math.min(W, bandH);
    const side = clampSide(maxSide, anchor.side ?? FACE_SQUARE);
    return cropSquareFromCenter(input, W, H, W * anchor.cx, H * anchor.cy, side);
}

async function faceThumbFromBandFallback(bandBuf: Buffer): Promise<Buffer> {
    return sharp(bandBuf)
        .resize(FACE, FACE, { fit: 'cover', position: 'attention' })
        .webp({ quality: 82 })
        .toBuffer();
}

/** Locate face via skin-tone centroid in the upper band, crop a tight square, resize. */
async function faceThumbFromFullBody(input: Buffer, slug?: string): Promise<Buffer> {
    const meta = await sharp(input).metadata();
    const W = meta.width ?? 1;
    const H = meta.height ?? 1;
    const bandH = Math.max(1, Math.round(H * HEAD_BAND));

    const anchor = slug ? FACE_CROP_ANCHORS[slug] : undefined;
    if (anchor) {
        return faceThumbFromAnchor(input, W, H, bandH, anchor);
    }

    const zoneH = Math.max(1, Math.round(bandH * FACE_ZONE));
    const bandBuf = await sharp(input)
        .extract({ left: 0, top: 0, width: W, height: bandH })
        .toBuffer();
    const { data, info } = await sharp(bandBuf).raw().toBuffer({ resolveWithObject: true });

    const centroid = fleshCentroid(data, W, zoneH, info.channels);
    if (centroid.count < FLESH_MIN) {
        return faceThumbFromBandFallback(bandBuf);
    }

    const side = clampSide(Math.min(W, bandH), FACE_SQUARE);
    return cropSquareFromCenter(
        input,
        W,
        bandH,
        centroid.x / centroid.count,
        centroid.y / centroid.count,
        side
    );
}

interface NormalizeStats {
    faceOut: number;
    fullOut: number;
    missingBoth: number;
}

async function normalizeSlug(
    slug: string,
    stats: NormalizeStats
): Promise<void> {
    const dir = join(CHAR_DIR, slug);
    const [faceSrc, fullSrc] = await Promise.all([
        findInput(dir, FACE_CANDIDATES),
        findInput(dir, FULL_CANDIDATES)
    ]);

    if (!faceSrc && !fullSrc) {
        stats.missingBoth++;
        return;
    }

    if (fullSrc) {
        const fullBuf = await readFile(fullSrc);
        const faceOutBuf = await faceThumbFromFullBody(fullBuf, slug);
        await writeFile(join(dir, 'face.webp'), faceOutBuf);
        stats.faceOut++;
        const fullOutBuf = await toSizedWebp(fullBuf, FULL_W, FULL_H, 'north');
        await writeFile(join(dir, 'full.webp'), fullOutBuf);
        stats.fullOut++;
        return;
    }

    const faceBuf = await readFile(faceSrc!);
    const faceOutBuf = await toSizedWebp(faceBuf, FACE, FACE, 'attention');
    await writeFile(join(dir, 'face.webp'), faceOutBuf);
    stats.faceOut++;
}

async function main(): Promise<void> {
    const { race: raceFilter, requested } = parseRaceFilter();
    if (requested && !raceFilter) {
        console.error('Invalid or missing race (use --race=Human or -r Human)');
        process.exit(1);
    }
    const combos = raceFilter
        ? allCharacterPortraitCombos().filter((c) => c.race === raceFilter)
        : allCharacterPortraitCombos();

    const stats: NormalizeStats = { faceOut: 0, fullOut: 0, missingBoth: 0 };
    for (const { slug } of combos) {
        await normalizeSlug(slug, stats);
    }

    const scope = raceFilter ? ` (${raceFilter} only)` : '';
    console.log(
        `Wrote ${stats.faceOut} face.webp (${FACE}×${FACE}), ${stats.fullOut} full.webp (${FULL_W}×${FULL_H}). ${stats.missingBoth} folders had no face.* or full.* sources.${scope}`
    );
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
