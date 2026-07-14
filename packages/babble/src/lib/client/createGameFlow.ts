import { goto } from '$app/navigation';
import { GameApiClient } from '$lib/GameApiClient';
import type { CreateGameOptions } from '$lib/game/lobby/gameOptions';
import { saveBabblePlayerSession } from '$lib/client/playerSession';
import type { createClientStorage } from 'multiplayer-framework/shared';

type ClientStorage = ReturnType<typeof createClientStorage>;

export async function createBabbleGameAndGoto(
    storage: ClientStorage,
    playerName: string,
    opts: CreateGameOptions
): Promise<void> {
    const result = await GameApiClient.createGame(playerName, opts);
    saveBabblePlayerSession(storage, result.gameId, result.player);
    await goto(`/game/${result.gameId}`);
}
