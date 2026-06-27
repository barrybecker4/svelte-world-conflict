import type { GalactopolyAction } from '$lib/game/actions/types';
import type { ReduceGalactopolyResult } from '$lib/game/actions/reduce';
import type { GalactopolyGameStateData, GameRecord } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { persistAndBroadcastAction } from '$lib/server/api-utils';

export async function executeGameAction(params: {
    gameId: string;
    game: GameRecord;
    gameState: GalactopolyGameState;
    gameStorage: GameStorage;
    platform?: App.Platform;
    action: GalactopolyAction;
}): Promise<{ result: ReduceGalactopolyResult; gameState: GalactopolyGameStateData }> {
    const { gameId, game, gameState, gameStorage, platform, action } = params;
    const result = await persistAndBroadcastAction(gameId, game, gameState, action, gameStorage, platform);
    return { result, gameState: game.gameState! };
}
