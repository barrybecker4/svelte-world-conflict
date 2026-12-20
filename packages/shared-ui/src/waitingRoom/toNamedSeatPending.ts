import type { PendingGameLike } from './types';

export type NamedSeatPlayer = {
    slotIndex: number;
    name?: string | null;
    isAI?: boolean;
};

export type NamedSeatRecord = {
    status: string;
    players: NamedSeatPlayer[];
    hostSlotIndex?: number;
    roomCode?: string;
    rematchArrivedSlots?: number[];
};

/** Shape a named-seat game record the way WaitingRoomShell counts seats. */
export function toNamedSeatPending<T extends NamedSeatRecord>(game: T): T & PendingGameLike {
    const hostSlotIndex = game.hostSlotIndex ?? 0;
    const playerSlots = game.players.map(player => {
        const name = player.name?.trim() ?? '';
        if (!name) return { slotIndex: player.slotIndex, type: 'Open' as const };
        if (player.isAI) return { slotIndex: player.slotIndex, type: 'AI' as const, name };
        return {
            slotIndex: player.slotIndex,
            type: player.slotIndex === hostSlotIndex ? ('Set' as const) : ('Human' as const),
            name
        };
    });

    return {
        ...game,
        hostSlotIndex,
        players: game.players
            .filter(player => (player.name?.trim() ?? '').length > 0)
            .map(player => ({
                slotIndex: player.slotIndex,
                name: player.name?.trim() ?? '',
                isAI: player.isAI
            })),
        pendingConfiguration: {
            hostSlotIndex,
            playerSlots
        }
    };
}
