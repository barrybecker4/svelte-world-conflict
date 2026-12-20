import { goto } from '$app/navigation';
import { playPath } from 'shared-ui';
import { GameApiClient } from '#lib/GameApiClient.js';
import type { CreateGameOptions } from '#lib/game/lobby/gameOptions.js';
import { saveBabblePlayerSession } from '#lib/client/playerSession.js';
import type { createClientStorage } from 'multiplayer-framework/shared';

type ClientStorage = ReturnType<typeof createClientStorage>;

export async function createBabbleGameAndGoto(
    storage: ClientStorage,
    playerName: string,
    opts: CreateGameOptions
): Promise<void> {
    const result = await GameApiClient.createGame(playerName, opts);
    saveBabblePlayerSession(storage, result.gameId, result.player);
    await goto(playPath(result.gameId));
}
