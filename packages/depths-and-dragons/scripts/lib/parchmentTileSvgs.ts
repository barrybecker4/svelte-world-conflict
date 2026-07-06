/** SVG builders for 32×32 parchment map tiles (programmatic Dyson-inspired style). */

const PARCHMENT = '#e6d9bc';
const PARCHMENT_DARK = '#d9c9a6';
const INK = '#2a2118';
const INK_LIGHT = '#4a3f32';
const FOG = '#14110e';
const VOID = '#0c0a09';
const GRASS = '#8fa86a';
const GRASS_DARK = '#6d8550';
const SCORCHED = '#9a7d52';
const CAVERN = '#b5a090';
const CAVERN_DARK = '#8a7868';
const DOOR_WOOD = '#6b4423';
const DOOR_GOLD = '#c9a227';

function svgTile(inner: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${inner}</svg>`;
}

function hatchWall(): string {
    const lines = Array.from({ length: 9 }, (_, i) => {
        const o = i * 4 - 2;
        return `<line x1="${o}" y1="0" x2="${o + 32}" y2="32" stroke="${INK}" stroke-width="1.2" opacity="0.55"/>`;
    }).join('');
    return `<rect width="32" height="32" fill="${INK}"/><rect x="1" y="1" width="30" height="30" fill="${INK_LIGHT}"/>${lines}<rect width="32" height="32" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
}

function floorInner(fill: string, stroke: string, grid: boolean): string {
    const gridLines = grid
        ? `<line x1="0" y1="16" x2="32" y2="16" stroke="${stroke}" stroke-width="0.6" opacity="0.35"/>
           <line x1="16" y1="0" x2="16" y2="32" stroke="${stroke}" stroke-width="0.6" opacity="0.35"/>`
        : '';
    return `<rect width="32" height="32" fill="${fill}"/>${gridLines}<rect x="0.5" y="0.5" width="31" height="31" fill="none" stroke="${stroke}" stroke-width="0.8" opacity="0.5"/>`;
}

export const PARCHMENT_TILE_COLS = 8;
export const PARCHMENT_TILE_ROWS = 3;
export const PARCHMENT_TILE_PX = 32;

/** Row-major sprite index → SVG string (must match ParchmentSprite in parchmentTileset.ts). */
export const PARCHMENT_TILE_SVGS: string[] = [
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT}"/><rect x="2" y="2" width="28" height="28" fill="${PARCHMENT_DARK}" opacity="0.12"/>`
    ),
    svgTile(`<rect width="32" height="32" fill="${FOG}"/>`),
    svgTile(`<rect width="32" height="32" fill="${VOID}"/>`),
    svgTile(floorInner(PARCHMENT_DARK, INK_LIGHT, true)),
    svgTile(floorInner('#cfc0a0', INK_LIGHT, true)),
    svgTile(hatchWall()),
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT_DARK}"/><rect x="6" y="4" width="20" height="24" fill="${DOOR_WOOD}" stroke="${INK}" stroke-width="1.2"/><rect x="22" y="14" width="3" height="4" fill="${DOOR_GOLD}"/>`
    ),
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT_DARK}"/><line x1="6" y1="16" x2="26" y2="16" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 3"/>`
    ),
    svgTile(floorInner(GRASS, GRASS_DARK, true)),
    svgTile(floorInner('#9eb878', GRASS_DARK, true)),
    svgTile(
        `<rect width="32" height="32" fill="${GRASS}"/><path d="M0 8 L32 8 M0 24 L32 24" stroke="${GRASS_DARK}" stroke-width="2"/><circle cx="8" cy="8" r="5" fill="${GRASS_DARK}" opacity="0.65"/><circle cx="24" cy="24" r="6" fill="${GRASS_DARK}" opacity="0.65"/>`
    ),
    svgTile(floorInner(CAVERN, CAVERN_DARK, false)),
    svgTile(
        `${hatchWall()}<rect width="32" height="32" fill="none" stroke="${CAVERN_DARK}" stroke-width="1.5" opacity="0.35"/>`
    ),
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT_DARK}"/>
         <line x1="0" y1="8" x2="32" y2="8" stroke="${INK_LIGHT}" stroke-width="0.5" opacity="0.45"/>
         <line x1="0" y1="16" x2="32" y2="16" stroke="${INK_LIGHT}" stroke-width="0.5" opacity="0.45"/>
         <line x1="0" y1="24" x2="32" y2="24" stroke="${INK_LIGHT}" stroke-width="0.5" opacity="0.45"/>
         <line x1="8" y1="0" x2="8" y2="32" stroke="${INK_LIGHT}" stroke-width="0.5" opacity="0.45"/>
         <line x1="16" y1="0" x2="16" y2="32" stroke="${INK_LIGHT}" stroke-width="0.5" opacity="0.45"/>
         <line x1="24" y1="0" x2="24" y2="32" stroke="${INK_LIGHT}" stroke-width="0.5" opacity="0.45"/>`
    ),
    svgTile(floorInner(SCORCHED, '#7a6340', true)),
    svgTile(floorInner('#d8ccb0', INK_LIGHT, false)),
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT_DARK}"/><rect x="8" y="10" width="16" height="10" fill="${INK_LIGHT}" opacity="0.35" stroke="${INK}" stroke-width="0.8"/>`
    ),
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT_DARK}"/><ellipse cx="16" cy="18" rx="10" ry="6" fill="${INK_LIGHT}" opacity="0.4"/><line x1="10" y1="12" x2="22" y2="12" stroke="${INK}" stroke-width="0.8"/>`
    ),
    svgTile(
        `<circle cx="16" cy="20" r="9" fill="${GRASS_DARK}"/><circle cx="16" cy="12" r="7" fill="#2d6a3f"/><circle cx="16" cy="8" r="5" fill="#1b4332"/>`
    ),
    svgTile(
        `<rect width="32" height="32" fill="${PARCHMENT_DARK}"/><rect x="6" y="18" width="20" height="4" fill="#78716c"/><rect x="8" y="14" width="16" height="4" fill="#a8a29e"/><rect x="10" y="10" width="12" height="4" fill="#d6d3d1"/>`
    ),
    svgTile(`<rect width="32" height="32" fill="#1e3a5f" opacity="0.85"/>`),
    svgTile(`<rect width="32" height="32" fill="${PARCHMENT}"/>`),
    svgTile(`<rect width="32" height="32" fill="${PARCHMENT}"/>`),
    svgTile(`<rect width="32" height="32" fill="${PARCHMENT}"/>`)
];
