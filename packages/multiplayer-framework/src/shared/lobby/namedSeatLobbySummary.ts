import type { LobbyGameSummary } from '../protocol';

export type NamedSeatPlayerLike = {
    name: string;
};

export type NamedSeatGameRecordLike<TPlayer extends NamedSeatPlayerLike = NamedSeatPlayerLike> = {
    gameId: string;
    roomCode?: string;
    hostSlotIndex?: number;
    status: string;
    players: TPlayer[];
    maxPlayers?: number;
    createdAt: number;
};

export function countSeatedPlayers(players: NamedSeatPlayerLike[]): number {
    return players.filter(p => p.name.trim().length > 0).length;
}

/** Keep host identity independent of seat order across lobby transfers. */
export function gameRecordToNamedSeatLobbySummary<TPlayer extends NamedSeatPlayerLike>(
    game: NamedSeatGameRecordLike<TPlayer>
): LobbyGameSummary<TPlayer> {
    const players = Array.isArray(game.players) ? game.players : [];
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        hostSlotIndex: game.hostSlotIndex,
        status: game.status,
        playerCount: countSeatedPlayers(players),
        maxPlayers: game.maxPlayers ?? players.length,
        createdAt: game.createdAt,
        players
    };
}
