/**
 * Release a pending-game seat when a subscribed WebSocket session disconnects.
 */

export interface PendingSeatPlayer {
    slotIndex: number;
    name?: string | null;
    color?: string;
    isAI?: boolean;
}

export interface PendingGameLike {
    status: string;
    players: PendingSeatPlayer[];
}

export function parsePlayerSlotFromId(playerId: string): number | null {
    const slot = parseInt(playerId, 10);
    return Number.isNaN(slot) ? null : slot;
}

export function clearPendingPlayerSeat<T extends PendingGameLike>(
    game: T,
    playerId: string,
    emptySeat: (slotIndex: number, existing: PendingSeatPlayer) => PendingSeatPlayer
): { game: T; changed: boolean } {
    if (game.status !== 'PENDING') {
        return { game, changed: false };
    }

    const slot = parsePlayerSlotFromId(playerId);
    if (slot === null) {
        return { game, changed: false };
    }

    const seat = game.players.find(p => p.slotIndex === slot);
    if (!seat?.name?.trim()) {
        return { game, changed: false };
    }

    const players = game.players.map(p => (p.slotIndex === slot ? emptySeat(slot, p) : p));
    return { game: { ...game, players }, changed: true };
}
