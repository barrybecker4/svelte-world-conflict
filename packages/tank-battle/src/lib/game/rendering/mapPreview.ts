import type { MapDefinition } from '$lib/game/maps/types';
import { MAP_PREVIEW_WALL_FILL } from '$lib/game/rendering/wallStyles';

export function drawMapPreview(
    ctx: CanvasRenderingContext2D,
    map: MapDefinition,
    size: number
): void {
    const rows = map.grid.length;
    const cols = map.grid[0]?.length ?? 0;
    if (rows === 0 || cols === 0) return;

    const cellW = size / cols;
    const cellH = size / rows;

    ctx.fillStyle = '#0a0f1a';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = MAP_PREVIEW_WALL_FILL;
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            if (map.grid[row]![col] === 1) {
                ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
            }
        }
    }

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
}
