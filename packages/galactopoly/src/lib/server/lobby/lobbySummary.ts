import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GameRecord } from '$lib/server/storage/GameStorage';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary & { gameType?: string } {
    const activeSlots = game.pendingConfiguration?.playerSlots?.filter((s) => s.type !== 'Off').length;
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: activeSlots ?? GALACTOPOLY_CONSTANTS.MAX_PLAYERS,
        createdAt: game.createdAt,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration,
        gameType: game.gameType
    };
}
