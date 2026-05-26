import type { LevelBlueprint } from '../types';

export function positionsFromBlueprint(
    blueprint: LevelBlueprint
): Record<string, { x: number; y: number }> {
    const positions: Record<string, { x: number; y: number }> = {};
    for (const room of blueprint.rooms) {
        positions[room.id] = { x: room.x, y: room.y };
    }
    return positions;
}

/** Deterministic layout alternates for variant pool members b–d (variant-a is hand-authored). */
export function deriveVariantPositions(
    base: Record<string, { x: number; y: number }>,
    variantId: string
): Record<string, { x: number; y: number }> {
    const out: Record<string, { x: number; y: number }> = {};
    for (const [roomId, p] of Object.entries(base)) {
        let x = p.x;
        let y = p.y;
        switch (variantId) {
            case 'b':
                x = -x;
                break;
            case 'c':
                y = -y;
                x += 3;
                break;
            case 'd':
                x = -x;
                y = -y;
                y += 2;
                break;
            default:
                break;
        }
        out[roomId] = { x, y };
    }
    return out;
}
