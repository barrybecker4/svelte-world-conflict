import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

function countSeatedPlayers(players: GameRecord['players']): number {
    return players.filter(p => p.name.trim().length > 0).length;
}

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary {
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: countSeatedPlayers(game.players),
        maxPlayers: game.players.length,
        createdAt: game.createdAt,
        players: game.players
    };
}
