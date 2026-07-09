import type { ClientStorage } from '../client/clientStorage';

export function saveNamedSeatPlayerSession(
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

export async function joinNamedSeatGame<TResult extends { player: { slotIndex: number; name: string } }>(
    joinApi: (gameId: string, playerName: string) => Promise<TResult>,
    storage: ClientStorage,
    gameId: string,
    playerName: string
): Promise<TResult> {
    const trimmedId = gameId.trim();
    const result = await joinApi(trimmedId, playerName);
    saveNamedSeatPlayerSession(storage, trimmedId, result.player);
    return result;
}
