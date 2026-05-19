import type { GameRecord } from './types';
import { claimablePlayerSlots, isClaimablePlayerSlot } from './playerReclaim';

export function getSlotClaim(game: GameRecord, slotIndex: number): string | undefined {
    return game.slotClaims?.[String(slotIndex)];
}

export function isSlotConnected(game: GameRecord, slotIndex: number): boolean {
    return game.connectedSlots?.[String(slotIndex)] === true;
}

export function setSlotConnected(game: GameRecord, slotIndex: number, connected: boolean): void {
    if (!connected) {
        if (!game.connectedSlots) return;
        delete game.connectedSlots[String(slotIndex)];
        if (Object.keys(game.connectedSlots).length === 0) delete game.connectedSlots;
        return;
    }
    if (!game.connectedSlots) game.connectedSlots = {};
    game.connectedSlots[String(slotIndex)] = true;
}

export function findSlotForClaim(game: GameRecord, claimId: string): number | null {
    if (!game.slotClaims || !claimId.trim()) return null;
    for (const [slotStr, cid] of Object.entries(game.slotClaims)) {
        if (cid === claimId) {
            const slot = parseInt(slotStr, 10);
            if (!Number.isNaN(slot)) return slot;
        }
    }
    return null;
}

export function availablePlayerSlots(game: GameRecord): number[] {
    return claimablePlayerSlots(game).filter((slot) => !isSlotConnected(game, slot));
}

export function assignSlotClaim(game: GameRecord, slotIndex: number, claimId: string): void {
    if (!game.slotClaims) game.slotClaims = {};
    game.slotClaims[String(slotIndex)] = claimId;
}

export function releaseSlotClaim(game: GameRecord, slotIndex: number): boolean {
    if (!game.slotClaims) return false;
    const key = String(slotIndex);
    if (!(key in game.slotClaims)) return false;
    delete game.slotClaims[key];
    if (Object.keys(game.slotClaims).length === 0) delete game.slotClaims;
    return true;
}

export function releaseSlotSession(game: GameRecord, slotIndex: number): void {
    releaseSlotClaim(game, slotIndex);
    setSlotConnected(game, slotIndex, false);
}

export function validateSlotClaim(game: GameRecord, slotIndex: number, claimId: string): string | null {
    const trimmed = claimId.trim();
    if (!trimmed) return 'claimId is required';
    if (!isClaimablePlayerSlot(game, slotIndex)) return 'Invalid adventurer slot';

    const ownedSlot = findSlotForClaim(game, trimmed);
    if (ownedSlot != null && ownedSlot !== slotIndex) {
        return 'This browser is already connected as another adventurer';
    }

    if (isSlotConnected(game, slotIndex)) {
        const slotOwner = getSlotClaim(game, slotIndex);
        if (slotOwner && slotOwner !== trimmed) {
            return 'That adventurer is already connected';
        }
    }
    return null;
}

export function connectPlayerSlot(game: GameRecord, slotIndex: number, claimId: string): void {
    assignSlotClaim(game, slotIndex, claimId);
    setSlotConnected(game, slotIndex, true);
}
