import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/server/storage/types.js';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary & { hostSlotIndex?: number } {
    const slotsLen = game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled').length;
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        hostSlotIndex: game.hostSlotIndex ?? game.players.find(p => !p.isAI)?.slotIndex,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: slotsLen ?? game.players.length,
        createdAt: game.createdAt,
        players: game.players.map(p => ({ slotIndex: p.slotIndex, name: p.name, isAI: p.isAI })),
        pendingConfiguration: game.pendingConfiguration
    };
}
