import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

function countSeatedPlayers(players: GameRecord['players'] | undefined): number {
    if (!Array.isArray(players)) return 0;
    return players.filter(p => p.name.trim().length > 0).length;
}

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary {
    const players = Array.isArray(game.players) ? game.players : [];
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: countSeatedPlayers(players),
        maxPlayers: players.length,
        createdAt: game.createdAt,
        players
    };
}
