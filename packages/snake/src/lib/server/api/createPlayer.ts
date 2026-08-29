import type { Player, AiDifficulty } from '$lib/game/entities/gameTypes';
import { getPlayerColor, getPlayerDefaultName } from '$lib/game/constants/playerConfigs';

export function createPlayer(
    name: string,
    slotIndex: number,
    isAI: boolean,
    difficulty?: AiDifficulty,
    userId?: string | null
): Player {
    return {
        slotIndex,
        name: name.trim() || getPlayerDefaultName(slotIndex),
        color: getPlayerColor(slotIndex),
        isAI,
        difficulty,
        userId: userId ?? null
    };
}
