import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GameRecord } from '#lib/server/storage/GameStorage.js';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary & { gameType?: string } {
    const activeSlots = game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Off').length;
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: activeSlots ?? GAME_CONSTANTS.MAX_PLAYERS,
        createdAt: game.createdAt,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration,
        gameType: game.gameType
    };
}
