/**
 * Generates 32×32 face and 260×500 full-body placeholder WebP images for each
 * allowed AD&D race × class × gender combo. Re-run after changing restrictions or options.
 *
 * For authored/high-res art drop full.png (or .jpg) in each slug folder, then run
 * `npm run normalize:character-portraits -w depths-and-dragons` to write full.webp (260×500) and
 * face.webp (32×32 crop from the full-body source; matches CharacterPortrait.svelte).
 *
 * Usage:
 *   npm run generate:character-placeholders -w depths-and-dragons
 *   npm run generate:human-portraits -w depths-and-dragons
 *   tsx scripts/generate-character-placeholders.ts --race=Elf
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { type CharacterRace } from '@dnd/game-core/character/characterOptions';
import {
    allCharacterPortraitCombos,
    type PortraitCombo
} from '@dnd/game-core/character/visuals/characterPortraits';
import { parseRaceFilter } from './lib/parseRaceFilter';
import { abbrev, placeholderSvg } from './lib/placeholderSvg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '../static/characters');

const FACE_SIZE = 32;
const FULL_WIDTH = 260;
const FULL_HEIGHT = 500;
const FACE_FONT_SIZE = 8;
const FULL_FONT_SIZE = 16;
const DEFAULT_BG = '#44403c';

const RACE_COLORS: Record<CharacterRace, string> = {
    Dragonborn: '#8b4513',
    Dwarf: '#6b5b4f',
    Elf: '#2d6a4f',
    Gnome: '#7b2cbf',
    'Half-Elf': '#457b9d',
    Halfling: '#bc6c25',
    'Half-Orc': '#4a7c59',
    Human: '#5c4d3c',
    Tiefling: '#9d0208'
};

async function writeWebp(path: string, svg: string, width: number, height: number): Promise<void> {
    const buf = await sharp(Buffer.from(svg)).resize(width, height).webp({ quality: 80 }).toBuffer();
    await writeFile(path, buf);
}

async function renderCombo(combo: PortraitCombo): Promise<void> {
    const { race, charClass, gender, slug } = combo;
    const dir = join(OUT_DIR, slug);
    await mkdir(dir, { recursive: true });
    const background = RACE_COLORS[race] ?? DEFAULT_BG;
    const faceLines = [abbrev(race), abbrev(charClass), gender === 'Male' ? 'M' : 'F'];
    const fullLines = [race, charClass, gender];

    await writeWebp(
        join(dir, 'face.webp'),
        placeholderSvg({
            width: FACE_SIZE,
            height: FACE_SIZE,
            background,
            lines: faceLines,
            fontSize: FACE_FONT_SIZE
        }),
        FACE_SIZE,
        FACE_SIZE
    );
    await writeWebp(
        join(dir, 'full.webp'),
        placeholderSvg({
            width: FULL_WIDTH,
            height: FULL_HEIGHT,
            background,
            lines: fullLines,
            fontSize: FULL_FONT_SIZE
        }),
        FULL_WIDTH,
        FULL_HEIGHT
    );
}

async function prepareOutDir(combos: PortraitCombo[], raceScoped: boolean): Promise<void> {
    if (raceScoped) {
        for (const { slug } of combos) {
            await rm(join(OUT_DIR, slug), { recursive: true, force: true });
        }
        await mkdir(OUT_DIR, { recursive: true });
        return;
    }
    await rm(OUT_DIR, { recursive: true, force: true });
    await mkdir(OUT_DIR, { recursive: true });
}

function selectCombos(raceFilter: CharacterRace | undefined): PortraitCombo[] {
    const all = allCharacterPortraitCombos();
    if (!raceFilter) return all;
    const filtered = all.filter((c) => c.race === raceFilter);
    if (filtered.length === 0) {
        throw new Error(`No portrait combos for race: ${raceFilter}`);
    }
    return filtered;
}

async function main(): Promise<void> {
    const { race: raceFilter, requested } = parseRaceFilter();
    if (requested && !raceFilter) {
        console.error('Invalid or missing race (use --race=Human or -r Human)');
        process.exit(1);
    }
    const combos = selectCombos(raceFilter);
    await prepareOutDir(combos, Boolean(raceFilter));

    for (const combo of combos) {
        await renderCombo(combo);
    }

    const scope = raceFilter ? ` (${raceFilter} only)` : '';
    console.log(
        `Wrote ${combos.length * 2} placeholder images (${combos.length} combos)${scope} to ${OUT_DIR}`
    );
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
