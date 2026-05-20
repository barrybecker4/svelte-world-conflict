/**
 * Generates 32×32 face and 260×500 full-body placeholder WebP images for each
 * allowed AD&D race × class × gender combo. Re-run after changing restrictions or options.
 *
 * For authored/high-res art drop full.png (or .jpg) in each slug folder, then run
 * `npm run normalize:character-portraits -w dungeons-and-dragons` to write full.webp (260×500) and
 * face.webp (32×32 crop from the full-body source; matches CharacterPortrait.svelte).
 *
 * Usage:
 *   npm run generate:character-placeholders -w dungeons-and-dragons
 *   npm run generate:human-portraits -w dungeons-and-dragons
 *   tsx scripts/generate-character-placeholders.ts --race=Elf
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { normalizeCharacterRace, type CharacterRace } from '../src/lib/game/character/characterOptions';
import { allCharacterPortraitCombos } from '../src/lib/game/character/characterPortraits';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '../static/characters');

const FACE_SIZE = 32;
const FULL_WIDTH = 260;
const FULL_HEIGHT = 500;

const RACE_COLORS: Record<string, string> = {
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

function abbrev(value: string, len = 2): string {
    const parts = value.replace(/-/g, ' ').split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
    }
    return value.slice(0, len).toUpperCase();
}

function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function placeholderSvg(
    width: number,
    height: number,
    bg: string,
    lines: string[],
    fontSize: number
): string {
    const lineHeight = fontSize * 1.35;
    const totalTextHeight = lines.length * lineHeight;
    const startY = (height - totalTextHeight) / 2 + fontSize;
    const textEls = lines
        .map((line, i) => {
            const y = startY + i * lineHeight;
            return `<text x="50%" y="${y}" text-anchor="middle" dominant-baseline="middle" fill="#f5f5f4" font-family="system-ui,sans-serif" font-size="${fontSize}" font-weight="600">${escapeXml(line)}</text>`;
        })
        .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${bg}"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="#44403c" stroke-width="1"/>
  ${textEls}
</svg>`;
}

async function writeWebp(path: string, svg: string, width: number, height: number): Promise<void> {
    const buf = await sharp(Buffer.from(svg)).resize(width, height).webp({ quality: 80 }).toBuffer();
    await writeFile(path, buf);
}

function parseRaceFilter(): CharacterRace | undefined {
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

async function main(): Promise<void> {
    const raceFilter = parseRaceFilter();
    const raceRequested =
        process.argv.some((a) => a.startsWith('--race=') || a === '--race') ||
        process.argv.includes('-r');
    if (raceRequested && !raceFilter) {
        console.error('Invalid or missing race (use --race=Human or -r Human)');
        process.exit(1);
    }
    let combos = allCharacterPortraitCombos();
    if (raceFilter) {
        combos = combos.filter((c) => c.race === raceFilter);
        if (combos.length === 0) {
            console.error(`No portrait combos for race: ${raceFilter}`);
            process.exit(1);
        }
        for (const { slug } of combos) {
            await rm(join(OUT_DIR, slug), { recursive: true, force: true });
        }
        await mkdir(OUT_DIR, { recursive: true });
    } else {
        await rm(OUT_DIR, { recursive: true, force: true });
        await mkdir(OUT_DIR, { recursive: true });
    }

    let written = 0;
    for (const { race, charClass, gender, slug } of combos) {
        const dir = join(OUT_DIR, slug);
        await mkdir(dir, { recursive: true });
        const bg = RACE_COLORS[race] ?? '#44403c';
        const faceLines = [abbrev(race), abbrev(charClass), gender === 'Male' ? 'M' : 'F'];
        const fullLines = [race, charClass, gender];

        await writeWebp(
            join(dir, 'face.webp'),
            placeholderSvg(FACE_SIZE, FACE_SIZE, bg, faceLines, 8),
            FACE_SIZE,
            FACE_SIZE
        );
        await writeWebp(
            join(dir, 'full.webp'),
            placeholderSvg(FULL_WIDTH, FULL_HEIGHT, bg, fullLines, 16),
            FULL_WIDTH,
            FULL_HEIGHT
        );
        written += 2;
    }
    const scope = raceFilter ? ` (${raceFilter} only)` : '';
    console.log(`Wrote ${written} placeholder images (${combos.length} combos)${scope} to ${OUT_DIR}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
