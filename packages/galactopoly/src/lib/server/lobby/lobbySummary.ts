import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GameRecord } from '#lib/server/storage/types.js';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary & { gameType?: string; hostSlotIndex?: number } {
    const activeSlots = game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled').length;
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        hostSlotIndex: game.players.find(p => !p.isAI)?.slotIndex,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: activeSlots ?? GALACTOPOLY_CONSTANTS.MAX_PLAYERS,
        createdAt: game.createdAt,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration,
        gameType: game.gameType
    };
}
