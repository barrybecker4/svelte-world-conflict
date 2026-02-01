import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { AI_DIFFICULTY_OPTIONS, AiDifficulty } from '$lib/game/entities/aiPersonalities';

export const defaultGameSettings = {
    aiDifficulty: AiDifficulty.NICE as string,
    maxTurns: GAME_CONSTANTS.MAX_TURN_OPTIONS[GAME_CONSTANTS.DEFAULT_TURN_COUNT_INDEX] as number,
    timeLimit: GAME_CONSTANTS.STANDARD_HUMAN_TIME_LIMIT as number,
    mapSize: 'Large' as string
};

export function validateAiDifficulty(value: string, fallback: string = defaultGameSettings.aiDifficulty): string {
    return AI_DIFFICULTY_OPTIONS.includes(value as AiDifficulty) ? value : fallback;
}

export function validateMaxTurns(value: number, fallback: number = defaultGameSettings.maxTurns): number {
    const validOptions: number[] = [...GAME_CONSTANTS.MAX_TURN_OPTIONS, GAME_CONSTANTS.UNLIMITED_TURNS];
    return validOptions.includes(value) ? value : fallback;
}

export function validateTimeLimit(value: number, fallback: number = defaultGameSettings.timeLimit): number {
    return GAME_CONSTANTS.TIME_LIMITS.includes(value as (typeof GAME_CONSTANTS.TIME_LIMITS)[number])
        ? value
        : fallback;
}

export function validateMapSize(value: string, fallback: string = defaultGameSettings.mapSize): string {
    const validOptions = ['Small', 'Medium', 'Large'];
    return validOptions.includes(value) ? value : fallback;
}
