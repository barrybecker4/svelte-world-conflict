import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/server/storage/types.js';
import { maxPlayersForGame } from '#lib/server/storage/maxPlayers.js';

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary {
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: maxPlayersForGame(game),
        createdAt: game.createdAt,
        players: game.players.map(p => ({ slotIndex: p.slotIndex, name: p.name })),
        pendingConfiguration: game.pendingConfiguration,
        roomCode: game.roomCode
    };
}
