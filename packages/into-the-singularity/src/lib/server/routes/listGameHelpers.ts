import type { GameRecord } from '$lib/game/types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { logger } from 'multiplayer-framework/shared';
import { MAX_PLAYERS_LIMIT, STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';

export function filterGamesByStaleness(
    games: GameRecord[],
    now: number,
    keepValid: boolean
): GameRecord[] {
    return games.filter(game => {
        const isWithinStale = now - game.createdAt < STALE_GAME_TIMEOUT_MS;
        return keepValid ? isWithinStale : !isWithinStale;
    });
}

export function mapGameToListEntry(game: GameRecord): Record<string, unknown> {
    const config = game.gameState?.config;
    const maxPlayersFromConfig = config?.maxPlayers ?? MAX_PLAYERS_LIMIT;
    const slots = game.pendingConfiguration?.playerSlots;
    const maxPlayers = slots?.length ?? maxPlayersFromConfig;
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers,
        createdAt: game.createdAt,
        pendingConfiguration: game.pendingConfiguration,
        players: game.players
    };
}

export async function cleanupOldGames(
    expiredGames: GameRecord[],
    gameStorage: GameStorage
): Promise<void> {
    for (const expiredGame of expiredGames) {
        try {
            await gameStorage.deleteGame(expiredGame.gameId);
        } catch (error) {
            logger.error(`Failed to delete expired game ${expiredGame.gameId}:`, error);
        }
    }
}
