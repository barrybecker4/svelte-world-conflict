import type { LobbyGameSummary } from '../protocol';

export type NamedSeatPlayerLike = {
    name: string;
};

export type NamedSeatGameRecordLike<TPlayer extends NamedSeatPlayerLike = NamedSeatPlayerLike> = {
    gameId: string;
    status: string;
    players: TPlayer[];
    maxPlayers: number;
    createdAt: number;
};

export function countSeatedPlayers(players: NamedSeatPlayerLike[]): number {
    return players.filter(p => p.name.trim().length > 0).length;
}

/**
 * Map a named-seat lobby game record to {@link LobbyGameSummary}.
 * Used by party games (babble, boggle, matchwise, sudoku-race, fermi-showdown).
 */
export function gameRecordToNamedSeatLobbySummary<TPlayer extends NamedSeatPlayerLike>(
    game: NamedSeatGameRecordLike<TPlayer>
): LobbyGameSummary<TPlayer> {
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: countSeatedPlayers(game.players),
        maxPlayers: game.maxPlayers,
        createdAt: game.createdAt,
        players: game.players
    };
}
