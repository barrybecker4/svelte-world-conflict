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
 *   npm run normalize:character-portraits -w dungeons-and-dragons
 *   npm run normalize:character-portraits -w dungeons-and-dragons -- --race=Human
 */
import { access, constants, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type ResizeOptions } from 'sharp';
import { normalizeCharacterRace } from '../src/lib/game/character/characterOptions';
import { allCharacterPortraitCombos } from '../src/lib/game/character/characterPortraits';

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

function parseRaceFilter(): ReturnType<typeof normalizeCharacterRace> | undefined {
    const eq = process.argv.find((a) => a.startsWith('--race='));
    if (eq) {
        const raw = eq.slice('--race='.length);
        return normalizeCharacterRace(raw);
    }
    const idx = process.argv.indexOf('--race');
    if (idx >= 0 && process.argv[idx + 1]) {
        return normalizeCharacterRace(process.argv[idx + 1]!);
    }
    const rIdx = process.argv.indexOf('-r');
    if (rIdx >= 0 && process.argv[rIdx + 1]) {
        return normalizeCharacterRace(process.argv[rIdx + 1]!);
    }
    return undefined;
}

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

function isFleshTone(r: number, g: number, b: number): boolean {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max - min < 15) return false;
    if (r < 55 || g < 35 || b < 25) return false;
    if (r <= g || r <= b) return false;
    if (r - g > 95 || r - b > 115) return false;
    return true;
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

function cropSquareFromCenter(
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

/** Locate face via skin-tone centroid in the upper band, crop a tight square, resize to 48×48. */
async function faceThumbFromFullBody(input: Buffer, slug?: string): Promise<Buffer> {
    const meta = await sharp(input).metadata();
    const W = meta.width ?? 1;
    const H = meta.height ?? 1;

    const bandH = Math.max(1, Math.round(H * HEAD_BAND));
    const zoneH = Math.max(1, Math.round(bandH * FACE_ZONE));
    const bandBuf = await sharp(input)
        .extract({ left: 0, top: 0, width: W, height: bandH })
        .toBuffer();
    const { data, info } = await sharp(bandBuf).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;

    let fleshX = 0;
    let fleshY = 0;
    let fleshN = 0;
    for (let y = 0; y < zoneH; y++) {
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * ch;
            if (isFleshTone(data[i]!, data[i + 1]!, data[i + 2]!)) {
                fleshX += x;
                fleshY += y;
                fleshN++;
            }
        }
    }

    const side = Math.max(28, Math.min(W, bandH, Math.round(Math.min(W, bandH) * FACE_SQUARE)));

    const anchor = slug ? FACE_CROP_ANCHORS[slug] : undefined;
    if (anchor) {
        const anchorSide = Math.max(
            28,
            Math.min(W, bandH, Math.round(Math.min(W, bandH) * (anchor.side ?? FACE_SQUARE)))
        );
        return cropSquareFromCenter(input, W, H, W * anchor.cx, H * anchor.cy, anchorSide);
    }

    if (fleshN < FLESH_MIN) {
        return sharp(bandBuf)
            .resize(FACE, FACE, { fit: 'cover', position: 'attention' })
            .webp({ quality: 82 })
            .toBuffer();
    }

    return cropSquareFromCenter(input, W, bandH, fleshX / fleshN, fleshY / fleshN, side);
}

async function main(): Promise<void> {
    const raceFilter = parseRaceFilter();
    let combos = allCharacterPortraitCombos();
    if (raceFilter) {
        combos = combos.filter((c) => c.race === raceFilter);
    }

    let faceOut = 0;
    let fullOut = 0;
    let missingBoth = 0;

    for (const { slug } of combos) {
        const dir = join(CHAR_DIR, slug);
        const faceSrc = await findInput(dir, FACE_CANDIDATES);
        const fullSrc = await findInput(dir, FULL_CANDIDATES);

        const faceBuf = faceSrc ? await readFile(faceSrc) : undefined;
        const fullBuf = fullSrc ? await readFile(fullSrc) : undefined;

        if (!faceBuf && !fullBuf) {
            missingBoth++;
            continue;
        }

        if (fullBuf) {
            const faceOutBuf = await faceThumbFromFullBody(fullBuf, slug);
            await writeFile(join(dir, 'face.webp'), faceOutBuf);
            faceOut++;

            const fullOutBuf = await toSizedWebp(fullBuf, FULL_W, FULL_H, 'north');
            await writeFile(join(dir, 'full.webp'), fullOutBuf);
            fullOut++;
        } else if (faceBuf) {
            const faceOutBuf = await toSizedWebp(faceBuf, FACE, FACE, 'attention');
            await writeFile(join(dir, 'face.webp'), faceOutBuf);
            faceOut++;
        }
    }

    const scope = raceFilter ? ` (${raceFilter} only)` : '';
    console.log(
        `Wrote ${faceOut} face.webp (${FACE}×${FACE}), ${fullOut} full.webp (${FULL_W}×${FULL_H}). ${missingBoth} folders had no face.* or full.* sources.${scope}`
    );
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
