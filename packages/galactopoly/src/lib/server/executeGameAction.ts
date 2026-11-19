import type { GalactopolyAction } from '#lib/game/actions/types.js';
import type { ReduceGalactopolyResult } from '#lib/game/actions/reduce.js';
import type { GalactopolyGameStateData, GameRecord } from '#lib/game/entities/gameTypes.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { persistAndBroadcastAction } from '#lib/server/api-utils.js';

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
