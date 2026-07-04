import type { GameRecord } from '$lib/game/types';
import type { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '$lib/GameApiClient';

type ClientStorage = ReturnType<typeof createClientStorage>;

export function saveSudokuPlayerSession(
    storage: ClientStorage,
    gameId: string,
    player: { slotIndex: number; name: string }
): void {
    storage.saveGameCreator(gameId, {
        playerId: String(player.slotIndex),
        playerSlotIndex: player.slotIndex,
        playerName: player.name
    });
}

export async function joinSudokuGame(storage: ClientStorage, gameId: string, playerName: string) {
    const trimmedId = gameId.trim();
    const result = await GameApiClient.joinGame(trimmedId, playerName);
    saveSudokuPlayerSession(storage, trimmedId, result.player);
    return result;
}

export function canEditBoard(game: GameRecord, mySlotIndex: number | null): boolean {
    return game.status === 'ACTIVE' && game.sudoku.phase === 'PLAYING' && mySlotIndex !== null;
}
