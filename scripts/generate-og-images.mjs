import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH = 1200;
const HEIGHT = 630;

const GAMES = [
    { pkg: 'babble', title: 'Babble', source: 'static/images/babble-home-bg.png' },
    { pkg: 'barricade', title: 'Barricade', source: 'static/images/barricade-home-bg.png' },
    { pkg: 'boggle', title: 'Word Shake', source: 'static/images/boggle-home-bg.png' },
    { pkg: 'capablanca-shogi', title: 'Capablanca Shogi Chess', source: 'static/images/capablanca-home-bg.png' },
    { pkg: 'code-cracker', title: 'Code Cracker', source: 'static/images/code-cracker-home-bg.png' },
    { pkg: 'depths-and-dragons', title: 'Depths & Dragons', source: 'static/images/home-bg.png' },
    { pkg: 'ethics-check', title: 'Ethics Check', source: 'static/images/ethics-check-home-bg.png' },
    { pkg: 'fermi-showdown', title: 'Fermi Showdown', source: 'static/images/fermi-home-bg.png' },
    { pkg: 'galactic-conflict', title: 'Galactic Conflict', source: 'static/images/home-bg.png' },
    { pkg: 'galactopoly', title: 'Galactopoly', source: 'static/images/home-bg.png' },
    { pkg: 'into-the-singularity', title: 'Into the Singularity', source: 'static/images/home-bg.png' },
    { pkg: 'mastery-quest', title: 'Mastery Quest', source: 'static/images/mastery-quest-home-bg.png' },
    { pkg: 'matchwise', title: 'Matchwise', source: 'static/images/matchwise-home-bg.png' },
    { pkg: 'q-day', title: 'Q-Day', source: 'static/images/q-day-home-bg.png' },
    { pkg: 'quantum-tic-tac-toe', title: 'Quantum Tic-Tac-Toe', source: 'static/images/home-bg.png' },
    { pkg: 'snake', title: 'Snake', source: 'static/images/snake-home-bg.png' },
    { pkg: 'space-war', title: 'Space War', source: 'static/images/space-war-home-bg.png' },
    { pkg: 'splash', title: 'Splash', source: 'static/images/splash-home-bg.png' },
    { pkg: 'sudoku-race', title: 'Sudoku Race', source: 'static/images/sudoku-race-home-bg.png' },
    { pkg: 'tank-battle', title: 'Tank Battle', source: 'static/images/tank-battle-home-bg.png' },
    { pkg: 'tic-tac-toe', title: 'Tic-Tac-Toe', source: 'static/favicon.svg' },
    { pkg: 'warfront', title: 'Warfront', source: 'static/images/warfront-home-bg.png' },
    { pkg: 'web-hockey', title: 'Web Hockey', source: 'static/images/web-hockey-home-bg.png' },
    { pkg: 'world-conflict', title: 'World Conflict', source: 'static/gameplay.png' }
];

function overlaySvg(title) {
    const safe = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    return Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="45%" stop-color="#020617" stop-opacity="0"/>
                <stop offset="100%" stop-color="#020617" stop-opacity="0.88"/>
            </linearGradient>
        </defs>
        <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#fade)"/>
        <text x="64" y="548" fill="#f8fafc" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="700">${safe}</text>
    </svg>`);
}

async function backgroundFor(game) {
    const sourcePath = join(root, 'packages', game.pkg, game.source);
    if (!existsSync(sourcePath)) {
        throw new Error(`Missing source image for ${game.pkg}: ${game.source}`);
    }

    if (sourcePath.endsWith('.svg')) {
        const icon = await sharp(sourcePath).resize(360, 360).png().toBuffer();
        return sharp({
            create: {
                width: WIDTH,
                height: HEIGHT,
                channels: 3,
                background: { r: 15, g: 23, b: 42 }
            }
        })
            .composite([{ input: icon, left: 420, top: 90 }])
            .png()
            .toBuffer();
    }

    return sharp(sourcePath).resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' }).png().toBuffer();
}

async function generate(game) {
    const background = await backgroundFor(game);
    const outPath = join(root, 'packages', game.pkg, 'static/og-image.jpg');
    await sharp(background)
        .composite([{ input: overlaySvg(game.title), left: 0, top: 0 }])
        .jpeg({ quality: 82, mozjpeg: true })
        .toFile(outPath);
    const meta = await sharp(outPath).metadata();
    console.log(`${game.pkg}: ${meta.width}x${meta.height}`);
}

const known = new Set(GAMES.map(game => game.pkg));
const discovered = readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .filter(name => existsSync(join(root, 'packages', name, 'src/app.html')))
    .filter(name => !['account-platform', 'usage-stats'].includes(name));

for (const pkg of discovered) {
    if (!known.has(pkg)) {
        throw new Error(`Add ${pkg} to GAMES in scripts/generate-og-images.mjs`);
    }
}

for (const game of GAMES) {
    await generate(game);
}
