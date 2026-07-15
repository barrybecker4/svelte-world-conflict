import type { PendingSeatPlayer } from '../../shared';

/** Colored human seat used by most named-seat party Games. */
export type NamedSeatColorPlayer = {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
};

export function namedSeatPlayerFromColors(
    colors: readonly string[],
    slotIndex: number,
    name: string
): NamedSeatColorPlayer {
    return {
        slotIndex,
        name,
        color: colors[slotIndex] ?? colors[0]!,
        isAI: false
    };
}

/** Empty-seat factory for pending-disconnect player-event handlers. */
export function createNamedSeatEmptySeatFromColors(colors: readonly string[]) {
    return (slotIndex: number, _existing: PendingSeatPlayer): PendingSeatPlayer => ({
        slotIndex,
        name: '',
        color: colors[slotIndex] ?? colors[0]!,
        isAI: false
    });
}

type GameWithColoredPlayers = {
    players: Array<{ slotIndex: number; name?: string | null; color?: string; isAI?: boolean }>;
};

/**
 * Standard named-seat applyJoin: claim slot with color, activate when lobby is ready.
 */
export function createNamedSeatLobbyReadyApplyJoin<
    TGame extends GameWithColoredPlayers,
    TPlayer extends NamedSeatColorPlayer = NamedSeatColorPlayer
>(opts: {
    colors: readonly string[];
    isLobbyReadyToStart: (game: TGame) => boolean;
    activateGameFromLobby: (game: TGame, now: number) => void;
    now?: () => number;
}): (game: TGame, playerName: string, joinSlot: number) => TPlayer {
    const now = opts.now ?? (() => Date.now());
    return (game, playerName, joinSlot) => {
        const newPlayer = namedSeatPlayerFromColors(opts.colors, joinSlot, playerName) as TPlayer;
        game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
        if (opts.isLobbyReadyToStart(game)) {
            opts.activateGameFromLobby(game, now());
        }
        return newPlayer;
    };
}
