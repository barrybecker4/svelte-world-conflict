import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/server/storage/types.js';
import { maxPlayersFromConfiguredSlots } from '#lib/server/storage/maxPlayers.js';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary {
    const configuredMax = maxPlayersFromConfiguredSlots(game.pendingConfiguration?.playerSlots);
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: configuredMax ?? game.players.length,
        createdAt: game.createdAt,
        players: game.players.map(p => ({ slotIndex: p.slotIndex, name: p.name })),
        pendingConfiguration: game.pendingConfiguration
    };
}
