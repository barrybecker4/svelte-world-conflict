import type { RequestHandler } from './$types';
import { jsonResponse, createStaleOpenGamesHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function getCreatorName(game: GameRecord): string {
    const humanPlayer = game.players.find(p => !p.isAI);
    return humanPlayer?.name || game.players[0]?.name || 'Unknown';
}

type OpenGameRow = {
    gameId: string;
    roomCode?: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    gameType: string;
    pendingConfiguration?: GameRecord['pendingConfiguration'];
    players: GameRecord['players'];
};

export const GET: RequestHandler = createStaleOpenGamesHandler<App.Platform, GameStorage, GameRecord, OpenGameRow>({
    createStorage: platform => GameStorage.create(platform),
    staleTimeoutMs: GALACTOPOLY_CONSTANTS.STALE_GAME_TIMEOUT_MS,
    loadGames: storage => storage.getOpenGames(),
    deleteExpired: (storage, gameId) => storage.deleteGame(gameId),
    assertPlatform: platform => {
        if (!platform.env?.GALACTOPOLY_KV) {
            return jsonResponse(
                {
                    error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.'
                },
                500
            );
        }
        return undefined;
    },
    formatGame: game => ({
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        creator: getCreatorName(game),
        hostSlotIndex: game.players.find(p => !p.isAI)?.slotIndex,
        playerCount: game.players.length,
        maxPlayers:
            game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled').length ??
            GALACTOPOLY_CONSTANTS.MAX_PLAYERS,
        createdAt: game.createdAt,
        gameType: game.gameType || 'MULTIPLAYER',
        pendingConfiguration: game.pendingConfiguration,
        players: game.players
    })
});
