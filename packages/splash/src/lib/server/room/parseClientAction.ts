import type { SplashAction } from '#lib/game/actions/types.js';
import { isPaintMode } from '#lib/game/actions/types.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';

/** Accept cells for any configured grid (up to CONFIG.GRID_N.max). */
const MAX_GRID = SPLASH_CONSTANTS.CONFIG.GRID_N.max;
const MAX_CELL = MAX_GRID * MAX_GRID;

function filterPaintCells(raw: unknown[]): number[] | null {
    if (raw.length > MAX_CELL) return null;
    const cells: number[] = [];
    for (const c of raw) {
        if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= MAX_CELL) {
            return null;
        }
        cells.push(c);
    }
    return cells.length > 0 ? cells : null;
}

export function parseClientAction(raw: unknown): SplashAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;
    if (slotIndex === null) return null;

    if (type === 'paint' && isPaintMode(action.mode) && Array.isArray(action.cells)) {
        const cells = filterPaintCells(action.cells);
        if (!cells) return null;
        return { type: 'paint', slotIndex, mode: action.mode, cells };
    }
    if (type === 'setPaintMode' && isPaintMode(action.mode)) {
        return { type: 'setPaintMode', slotIndex, mode: action.mode };
    }
    if (
        type === 'setPaintIndicator' &&
        isPaintMode(action.mode) &&
        typeof action.cell === 'number' &&
        Number.isInteger(action.cell) &&
        action.cell >= 0 &&
        action.cell < MAX_CELL &&
        typeof action.active === 'boolean'
    ) {
        return {
            type: 'setPaintIndicator',
            slotIndex,
            mode: action.mode,
            cell: action.cell,
            active: action.active
        };
    }

    return null;
}
