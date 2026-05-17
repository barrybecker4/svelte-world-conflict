/**
 * Resizes authored portrait sources to the exact pixel sizes the UI expects:
 * - face.webp → 32×32 (thumbnail in CharacterPortrait.svelte)
 * - full.webp → 260×500 (hover preview)
 *
 * Looks for face.png / face.jpg / face.jpeg / face.webp (first match wins) and writes face.webp.
 * Same for full.* → full.webp. Reads via buffer before writing so in-place webp works.
 *
 * Usage:
 *   npm run normalize:character-portraits -w dungeons-and-dragons
 *   npm run normalize:character-portraits -w dungeons-and-dragons -- --race=Human
 */
import { access, constants, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type ResizeOptions } from 'sharp';
import { normalizeCharacterRace } from '../src/lib/game/characterOptions';
import { allCharacterPortraitCombos } from '../src/lib/game/characterPortraits';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHAR_DIR = join(__dirname, '../static/characters');

/** Must match CharacterPortrait.svelte (face img 32×32, preview 260×500). */
const FACE = 32;
const FULL_W = 260;
const FULL_H = 500;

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

async function toSizedWebp(
    inputPath: string,
    width: number,
    height: number,
    position: NonNullable<ResizeOptions['position']>
): Promise<Buffer> {
    const input = await readFile(inputPath);
    return sharp(input)
        .resize(width, height, { fit: 'cover', position })
        .webp({ quality: 82 })
        .toBuffer();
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

        if (!faceSrc && !fullSrc) {
            missingBoth++;
            continue;
        }

        if (faceSrc) {
            const buf = await toSizedWebp(faceSrc, FACE, FACE, 'attention');
            await writeFile(join(dir, 'face.webp'), buf);
            faceOut++;
        }
        if (fullSrc) {
            const buf = await toSizedWebp(fullSrc, FULL_W, FULL_H, 'centre');
            await writeFile(join(dir, 'full.webp'), buf);
            fullOut++;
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
