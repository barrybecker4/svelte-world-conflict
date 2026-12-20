import type { GameRecord } from '#lib/game/types.js';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { MAX_PLAYERS_LIMIT, STALE_GAME_TIMEOUT_MS } from '#lib/game/constants/index.js';

export function filterGamesByStaleness(games: GameRecord[], now: number, keepValid: boolean): GameRecord[] {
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
        roomCode: game.roomCode,
        hostSlotIndex: game.players.find(p => !p.isAI)?.slotIndex,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers,
        createdAt: game.createdAt,
        pendingConfiguration: game.pendingConfiguration,
        players: game.players
    };
}

export async function cleanupOldGames(expiredGames: GameRecord[], gameStorage: GameStorage): Promise<void> {
    for (const expiredGame of expiredGames) {
        await gameStorage.deleteGame(expiredGame.gameId);
    }
}
