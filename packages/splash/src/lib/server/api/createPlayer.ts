import type { Player, AiDifficulty } from '#lib/game/entities/gameTypes.js';
import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';

export function createPlayer(
    name: string,
    slotIndex: number,
    isAI: boolean,
    difficulty?: AiDifficulty
): Player {
    const trimmed = name.trim();
    if (!trimmed) {
        throw new Error(`Player name is required for slot ${slotIndex}`);
    }
    return {
        slotIndex,
        name: trimmed,
        color: getPlayerColor(slotIndex),
        isAI,
        difficulty,
        stealVolume: 0,
        ownDrained: 0
    };
}
