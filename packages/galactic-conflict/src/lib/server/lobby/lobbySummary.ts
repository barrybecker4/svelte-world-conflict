import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/server/storage/types.js';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary {
    const slotsLen = game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled').length;
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: slotsLen ?? game.players.length,
        createdAt: game.createdAt,
        players: game.players.map(p => ({ slotIndex: p.slotIndex, name: p.name })),
        pendingConfiguration: game.pendingConfiguration
    };
}
