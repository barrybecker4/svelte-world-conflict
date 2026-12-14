import { goto } from '$app/navigation';
import { GameApiClient } from '#lib/client/api/GameApiClient.js';

export async function joinByRoomCode(roomCode: string): Promise<void> {
    const { gameId } = await GameApiClient.resolveRoomCode(roomCode);
    await goto(`/game/${gameId}`);
}
