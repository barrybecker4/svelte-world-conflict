import type { GameRecord, Player } from './types';

/**
 * Move a seated human to an empty lobby seat (role pick / seat swap with vacant slot).
 * Returns an error message when the move is not allowed.
 */
export function movePlayerToEmptySeat(
    game: GameRecord,
    fromSlot: number,
    toSlot: number
): { ok: true; player: Player } | { ok: false; error: string } {
    if (game.status !== 'PENDING') {
        return { ok: false, error: 'Seats can only be changed in the lobby' };
    }
    if (fromSlot === toSlot) {
        const self = game.players.find(player => player.slotIndex === fromSlot);
        if (!self?.name?.trim()) return { ok: false, error: 'You are not seated' };
        return { ok: true, player: self };
    }

    const from = game.players.find(player => player.slotIndex === fromSlot);
    const to = game.players.find(player => player.slotIndex === toSlot);
    if (!from?.name?.trim() || from.isAI) {
        return { ok: false, error: 'You are not seated' };
    }
    if (!to) {
        return { ok: false, error: 'Invalid seat' };
    }
    if (to.name?.trim()) {
        return { ok: false, error: 'That seat is taken' };
    }

    const moved: Player = {
        ...from,
        slotIndex: toSlot,
        color: to.color || from.color
    };
    const vacated: Player = {
        ...to,
        slotIndex: fromSlot,
        name: '',
        isAI: false,
        userId: undefined
    };

    game.players = game.players.map(player => {
        if (player.slotIndex === fromSlot) return vacated;
        if (player.slotIndex === toSlot) return moved;
        return player;
    });

    if (game.hostSlotIndex === fromSlot) {
        game.hostSlotIndex = toSlot;
    }

    return { ok: true, player: moved };
}
