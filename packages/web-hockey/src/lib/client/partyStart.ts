import { goto } from '$app/navigation';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { saveGameCreator } from '#lib/client/stores/clientStorage.js';

export async function playWithFriends(playerName: string): Promise<void> {
    const result = await GameApiClient.quickPlay(playerName);

    if (result.action === 'create' && result.player) {
        saveGameCreator(result.gameId, {
            playerId: result.player.slotIndex.toString(),
            playerSlotIndex: result.player.slotIndex,
            playerName: result.player.name,
            isCreator: true
        });
    }

    await goto(`/game/${result.gameId}`);
}

export async function joinByRoomCode(roomCode: string): Promise<void> {
    const { gameId } = await GameApiClient.resolveRoomCode(roomCode);
    await goto(`/game/${gameId}`);
}
