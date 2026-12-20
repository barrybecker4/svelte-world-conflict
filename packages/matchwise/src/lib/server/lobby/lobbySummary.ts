import { gameRecordToNamedSeatLobbySummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

export function gameRecordToLobbySummary(game: GameRecord) {
    return { ...gameRecordToNamedSeatLobbySummary(game), roomCode: game.roomCode };
}
