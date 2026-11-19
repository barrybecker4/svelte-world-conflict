import type { SnakeAction } from '#lib/game/actions/types.js';

export function parseClientAction(raw: unknown): SnakeAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;

    if (type === 'turn' && slotIndex !== null) {
        const direction = action.direction;
        if (direction === -1 || direction === 1) {
            return { type: 'turn', slotIndex, direction };
        }
    }

    return null;
}
