import { goto } from '$app/navigation';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';

export async function joinByRoomCode(roomCode: string): Promise<void> {
    const { gameId } = await GameApiClient.resolveRoomCode(roomCode);
    await goto(`/game/${gameId}`);
}
