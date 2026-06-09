import type { GameRecord } from '@dnd/game-core/types';
import {
    connectPlayerSlot,
    getSlotClaim,
    isSlotConnected,
    pruneStaleConnections,
    validateSlotClaim
} from '@dnd/game-core/player/slotClaims';
import type { GameStorage } from '../storage/GameStorage';
import { VersionConflictError } from '../storage/GameStorage';

export class ClaimSlotRejected extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ClaimSlotRejected';
    }
}

export type ClaimPlayerSlotRequest = {
    slotIndex: number;
    claimId: string;
};

export type ClaimPlayerSlotResult =
    | { ok: true; game: GameRecord; playerSlotIndex: number; claimId: string; idempotent: boolean }
    | { ok: false; status: number; error: string; retryable?: boolean };

function idempotentReconnectResult(
    game: GameRecord,
    slotIndex: number,
    claimId: string
): ClaimPlayerSlotResult | null {
    if (getSlotClaim(game, slotIndex) !== claimId || !isSlotConnected(game, slotIndex)) {
        return null;
    }
    return { ok: true, game, playerSlotIndex: slotIndex, claimId, idempotent: true };
}

export async function executeClaimPlayerSlot(
    storage: GameStorage,
    gameId: string,
    existing: GameRecord,
    request: ClaimPlayerSlotRequest
): Promise<ClaimPlayerSlotResult> {
    const { slotIndex, claimId } = request;

    const validationError = validateSlotClaim(existing, slotIndex, claimId);
    if (validationError) {
        return { ok: false, status: 409, error: validationError };
    }

    const idempotent = idempotentReconnectResult(existing, slotIndex, claimId);
    if (idempotent) return idempotent;

    try {
        const game = await storage.saveGameWithRetry(gameId, (g) => {
            pruneStaleConnections(g);
            const err = validateSlotClaim(g, slotIndex, claimId);
            if (err) throw new ClaimSlotRejected(err);
            connectPlayerSlot(g, slotIndex, claimId);
        });
        return { ok: true, game, playerSlotIndex: slotIndex, claimId, idempotent: false };
    } catch (error) {
        if (error instanceof ClaimSlotRejected) {
            return { ok: false, status: 409, error: error.message };
        }
        if (error instanceof VersionConflictError) {
            return { ok: false, status: 409, error: error.message, retryable: true };
        }
        throw error;
    }
}
