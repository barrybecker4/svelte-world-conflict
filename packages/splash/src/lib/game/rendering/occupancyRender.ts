import { structureTintFromPlayer } from '#lib/game/rendering/playerVisuals.js';

/**
 * Draw owned occupancy: pale player-tinted fill + builder-colored edges where
 * a neighbor is empty or owned by someone else.
 */
export function drawOwnedOccupancy(
    ctx: CanvasRenderingContext2D,
    occ: Uint8Array,
    players: readonly { color: string }[],
    n: number,
    cellW: number,
    cellH: number
): void {
    const borderW = Math.max(1, Math.min(cellW, cellH) * 0.18);
    const fallback = '#f8fafc';

    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const owner = occ[i + j * n]!;
            if (!owner) continue;
            const color = players[owner - 1]?.color ?? fallback;
            const sx = i * cellW;
            const sy = (n - 1 - j) * cellH;
            ctx.fillStyle = structureTintFromPlayer(color);
            ctx.fillRect(sx, sy, cellW + 0.5, cellH + 0.5);
        }
    }

    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const owner = occ[i + j * n]!;
            if (!owner) continue;
            const color = players[owner - 1]?.color ?? fallback;
            const sx = i * cellW;
            const sy = (n - 1 - j) * cellH;
            ctx.fillStyle = color;
            // Visual top → higher j; bottom → lower j (canvas y is flipped).
            if (edgeNeedsBorder(occ, n, owner, i, j + 1)) {
                ctx.fillRect(sx, sy, cellW + 0.5, borderW);
            }
            if (edgeNeedsBorder(occ, n, owner, i, j - 1)) {
                ctx.fillRect(sx, sy + cellH - borderW, cellW + 0.5, borderW);
            }
            if (edgeNeedsBorder(occ, n, owner, i - 1, j)) {
                ctx.fillRect(sx, sy, borderW, cellH + 0.5);
            }
            if (edgeNeedsBorder(occ, n, owner, i + 1, j)) {
                ctx.fillRect(sx + cellW - borderW, sy, borderW, cellH + 0.5);
            }
        }
    }
}

function edgeNeedsBorder(
    occ: Uint8Array,
    n: number,
    owner: number,
    ni: number,
    nj: number
): boolean {
    if (ni < 0 || nj < 0 || ni >= n || nj >= n) return true;
    return occ[ni + nj * n] !== owner;
}
