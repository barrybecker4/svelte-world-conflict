import { gameRecordToNamedSeatLobbySummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '$lib/game/types';

export function gameRecordToLobbySummary(game: GameRecord) {
    return gameRecordToNamedSeatLobbySummary(game);
}
