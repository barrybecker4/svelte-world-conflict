import { joinNamedSeatGame, saveNamedSeatPlayerSession } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';
import type { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/GameApiClient.js';

type ClientStorage = ReturnType<typeof createClientStorage>;

export const saveSudokuPlayerSession = saveNamedSeatPlayerSession;

export async function joinSudokuGame(storage: ClientStorage, gameId: string, playerName: string) {
    return joinNamedSeatGame((id, name) => GameApiClient.joinGame(id, name), storage, gameId, playerName);
}

export function canEditBoard(game: GameRecord, mySlotIndex: number | null): boolean {
    if (game.status !== 'ACTIVE' || game.sudoku.phase !== 'PLAYING' || mySlotIndex === null) {
        return false;
    }
    if (game.sudoku.failedAtBySlot?.[String(mySlotIndex)] != null) {
        return false;
    }
    return true;
}
