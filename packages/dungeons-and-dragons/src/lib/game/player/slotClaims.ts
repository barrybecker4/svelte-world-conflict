import type { GameRecord } from '../types';
import { claimablePlayerSlots, isClaimablePlayerSlot } from './playerReclaim';

/** Presence older than this is treated as disconnected (tab closed, network drop, etc.) */
export const CONNECTED_STALE_MS = 3 * 60 * 1000;

export function getSlotClaim(game: GameRecord, slotIndex: number): string | undefined {
    return game.slotClaims?.[String(slotIndex)];
}

export function isSlotConnected(game: GameRecord, slotIndex: number): boolean {
    const key = String(slotIndex);
    if (game.connectedSlots?.[key] !== true) return false;
    const at = game.connectedAt?.[key];
    if (at == null) return false;
    return Date.now() - at < CONNECTED_STALE_MS;
}

export function setSlotConnected(game: GameRecord, slotIndex: number, connected: boolean): void {
    const key = String(slotIndex);
    if (!connected) {
        if (game.connectedSlots) {
            delete game.connectedSlots[key];
            if (Object.keys(game.connectedSlots).length === 0) delete game.connectedSlots;
        }
        if (game.connectedAt) {
            delete game.connectedAt[key];
            if (Object.keys(game.connectedAt).length === 0) delete game.connectedAt;
        }
        return;
    }
    if (!game.connectedSlots) game.connectedSlots = {};
    game.connectedSlots[key] = true;
    if (!game.connectedAt) game.connectedAt = {};
    game.connectedAt[key] = Date.now();
}

export function touchSlotConnection(game: GameRecord, slotIndex: number): void {
    const key = String(slotIndex);
    if (game.connectedSlots?.[key] !== true) return;
    if (!game.connectedAt) game.connectedAt = {};
    game.connectedAt[key] = Date.now();
}

export function pruneStaleConnections(game: GameRecord): boolean {
    if (!game.connectedSlots) return false;
    let changed = false;
    for (const key of Object.keys(game.connectedSlots)) {
        const slot = parseInt(key, 10);
        if (Number.isNaN(slot)) continue;
        if (!isSlotConnected(game, slot)) {
            setSlotConnected(game, slot, false);
            changed = true;
        }
    }
    return changed;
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

/** Clears live presence only; keeps the slot claim so the same browser can rejoin. */
export function releaseSlotPresence(game: GameRecord, slotIndex: number): void {
    setSlotConnected(game, slotIndex, false);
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
