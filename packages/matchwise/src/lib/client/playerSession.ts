import { GameApiClient } from '$lib/GameApiClient';
import type { createClientStorage } from 'multiplayer-framework/shared';

type ClientStorage = ReturnType<typeof createClientStorage>;

export function saveMatchwisePlayerSession(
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

export async function joinMatchwiseGame(storage: ClientStorage, gameId: string, playerName: string) {
    const trimmedId = gameId.trim();
    const result = await GameApiClient.joinGame(trimmedId, playerName);
    saveMatchwisePlayerSession(storage, trimmedId, result.player);
    return result;
}

export function canClaimMatches(game: { status: string }, mySlotIndex: number | null): boolean {
    return game.status === 'ACTIVE' && mySlotIndex !== null;
}
