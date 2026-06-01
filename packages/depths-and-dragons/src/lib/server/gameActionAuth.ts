import type { GameRecord } from '@dnd/game-core/types';
import { getSlotClaim, isSlotConnected } from '@dnd/game-core/player/slotClaims';
import { isClaimablePlayerSlot } from '@dnd/game-core/player/playerReclaim';

export type SlotAuthResult = { ok: true } | { ok: false; status: number; error: string };

export function requireSlotClaimAuth(
    game: GameRecord,
    slotIndex: number | null | undefined,
    claimId: string | null | undefined,
    options: { requireHost?: boolean; requireConnected?: boolean } = {}
): SlotAuthResult {
    if (slotIndex == null || Number.isNaN(slotIndex)) {
        return { ok: false, status: 400, error: 'playerSlot is required' };
    }
    const trimmed = (claimId ?? '').trim();
    if (!trimmed) {
        return { ok: false, status: 400, error: 'claimId is required' };
    }
    if (!isClaimablePlayerSlot(game, slotIndex)) {
        return { ok: false, status: 403, error: 'Invalid player slot' };
    }
    if (options.requireHost && slotIndex !== game.hostSlotIndex) {
        return { ok: false, status: 403, error: 'Only the host can perform this action' };
    }
    const slotClaim = getSlotClaim(game, slotIndex);
    if (!slotClaim || slotClaim !== trimmed) {
        return { ok: false, status: 403, error: 'Not authorized for this slot' };
    }
    if (options.requireConnected && !isSlotConnected(game, slotIndex)) {
        return { ok: false, status: 403, error: 'Player is not connected' };
    }
    return { ok: true };
}
