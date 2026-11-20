import type { TableGeometry } from '#lib/game/entities/gameTypes.js';

/** Rotation (radians) so this player's goal faces screen-bottom (+Y in canvas). */
export function viewRotationForSlot(table: TableGeometry, slotIndex: number): number {
    const goal = table.goals.find(g => g.slotIndex === slotIndex);
    if (!goal) return 0;
    // Canvas Y increases downward. "Goal at bottom" ⇒ outward aligns with +Y.
    const current = Math.atan2(goal.outwardY, goal.outwardX);
    const desired = Math.PI / 2; // +Y
    return desired - current;
}

/** Axis-aligned size of the table after view rotation (for canvas fit). */
export function viewFitSize(table: TableGeometry, viewSlot: number): { width: number; height: number } {
    const box = viewFitBox(table, viewSlot);
    return { width: box.width, height: box.height };
}

/**
 * Rotated bounding box of the table relative to its center. Odd-sided tables (pentagon) are not
 * symmetric about their center, so drawing must center on (offsetX, offsetY), not the table center.
 */
export function viewFitBox(
    table: TableGeometry,
    viewSlot: number
): { width: number; height: number; offsetX: number; offsetY: number } {
    const rot = viewRotationForSlot(table, viewSlot);
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const v of table.vertices) {
        const x = v.x - table.centerX;
        const y = v.y - table.centerY;
        const rx = x * c - y * s;
        const ry = x * s + y * c;
        minX = Math.min(minX, rx);
        maxX = Math.max(maxX, rx);
        minY = Math.min(minY, ry);
        maxY = Math.max(maxY, ry);
    }
    return {
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
        offsetX: (minX + maxX) / 2,
        offsetY: (minY + maxY) / 2
    };
}
