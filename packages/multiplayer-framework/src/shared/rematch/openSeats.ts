import type { RematchGameRecordLike, RematchPlayerLike } from './types';

export type RematchPendingSlotLike = {
    slotIndex: number;
    type: string;
    name?: string;
    /** Who held this seat last game; joins by that name get it back (findJoinSlotForPlayer). */
    reservedFor?: string;
};

export type RematchGameWithPending = RematchGameRecordLike & {
    pendingConfiguration?: {
        playerSlots?: RematchPendingSlotLike[];
    };
};

/** True when pendingConfiguration still has an Open seat. */
export function pendingHasOpenSlots(game: RematchGameWithPending): boolean {
    return (
        game.pendingConfiguration?.playerSlots?.some(slot => slot.type === 'Open') ?? false
    );
}

/**
 * Keep the rematch initiator (+ AI) seated; convert other human Set seats to Open
 * so the sibling appears in the open-games lobby.
 */
export function openAbsentHumanRematchSlots<TSlot extends RematchPendingSlotLike>(
    playerSlots: TSlot[],
    initiatorSlotIndex: number
): TSlot[] {
    return playerSlots.map(slot => {
        if (slot.type !== 'Set' || slot.slotIndex === initiatorSlotIndex) {
            return slot;
        }
        const open = { ...slot, type: 'Open' as const };
        if (slot.name?.trim()) open.reservedFor = slot.name.trim();
        delete open.name;
        return open;
    });
}

/** Players seated at rematch create time: initiator human + all AI. */
export function seatedPlayersForRematchCreate<TPlayer extends RematchPlayerLike>(
    sourcePlayers: TPlayer[],
    initiatorSlotIndex: number
): TPlayer[] {
    return sourcePlayers.filter(p => p.isAI || p.slotIndex === initiatorSlotIndex);
}

/**
 * Named-seat party rematch: keep every roster row, but clear non-initiator human names
 * so the open-games lobby shows Join and join can reclaim the same slot/role.
 */
export function openAbsentNamedSeatHumans<TPlayer extends RematchPlayerLike>(
    sourcePlayers: TPlayer[],
    initiatorSlotIndex: number
): TPlayer[] {
    return sourcePlayers.map(p => {
        if (p.isAI || p.slotIndex === initiatorSlotIndex) {
            return { ...p };
        }
        return { ...p, name: '' };
    });
}

export type ClaimRematchSeatResult = 'already_seated' | 'claimed' | 'unavailable';

/**
 * Seat a returning rematch player: claim Open configured slot, or fill empty named seat.
 */
export function claimRematchSeat<TPlayer extends RematchPlayerLike>(
    game: RematchGameWithPending & { players: TPlayer[] },
    slotIndex: number,
    player: TPlayer
): ClaimRematchSeatResult {
    const seated = game.players.find(p => p.slotIndex === slotIndex);
    if (seated?.name.trim()) {
        return 'already_seated';
    }

    const slots = game.pendingConfiguration?.playerSlots;
    if (slots?.length) {
        const slot = slots.find(s => s.slotIndex === slotIndex);
        if (!slot || slot.type !== 'Open') {
            return 'unavailable';
        }
        if (seated) {
            // Slot open in config but a nameless row exists — replace.
            Object.assign(seated, player, { slotIndex });
        } else {
            game.players.push({ ...player, slotIndex });
        }
        slot.type = 'Set';
        slot.name = player.name;
        return 'claimed';
    }

    if (seated && !seated.name.trim()) {
        Object.assign(seated, player, { slotIndex });
        return 'claimed';
    }

    return 'unavailable';
}
