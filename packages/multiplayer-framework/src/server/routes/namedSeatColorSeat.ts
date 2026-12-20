import type { PendingSeatPlayer, RematchPendingSlotLike } from '../../shared';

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
    players: Array<PendingSeatPlayer & { role?: string }>;
    rematchArrivedSlots?: number[];
    pendingConfiguration?: { playerSlots?: RematchPendingSlotLike[] };
};

/** Rematch arrivals alone cannot fill a row reopened by a pending leave. */
export function isNamedSeatRosterReady(game: GameWithColoredPlayers): boolean {
    return (
        game.players.length > 0 &&
        !game.pendingConfiguration?.playerSlots?.some(slot => slot.type === 'Open') &&
        game.players.every(
            p => p.isAI || (p.name?.trim() && (!game.rematchArrivedSlots || game.rematchArrivedSlots.includes(p.slotIndex)))
        )
    );
}

/**
 * Standard named-seat applyJoin: claim slot with color, activate when lobby is ready.
 */
export function createNamedSeatLobbyReadyApplyJoin<
    TGame extends GameWithColoredPlayers,
    TPlayer extends NamedSeatColorPlayer = NamedSeatColorPlayer
>(opts: {
    colors: readonly string[];
    isLobbyReadyToStart?: (game: TGame) => boolean;
    activateGameFromLobby: (game: TGame, now: number) => void;
    now?: () => number;
}): (game: TGame, playerName: string, joinSlot: number) => TPlayer {
    const now = opts.now ?? (() => Date.now());
    return (game, playerName, joinSlot) => {
        const seat = game.players.find(p => p.slotIndex === joinSlot);
        const newPlayer = {
            ...namedSeatPlayerFromColors(opts.colors, joinSlot, playerName),
            ...(seat?.role !== undefined ? { role: seat.role } : {})
        } as TPlayer;
        game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
        const slot = game.pendingConfiguration?.playerSlots?.find(s => s.slotIndex === joinSlot);
        if (slot?.type === 'Open') {
            slot.type = 'Set';
            slot.name = playerName;
            delete slot.reservedFor;
        }
        if (game.rematchArrivedSlots && !game.rematchArrivedSlots.includes(joinSlot)) {
            game.rematchArrivedSlots = [...game.rematchArrivedSlots, joinSlot].sort((a, b) => a - b);
        }
        if (isNamedSeatRosterReady(game) && (opts.isLobbyReadyToStart?.(game) ?? true)) {
            opts.activateGameFromLobby(game, now());
        }
        return newPlayer;
    };
}
