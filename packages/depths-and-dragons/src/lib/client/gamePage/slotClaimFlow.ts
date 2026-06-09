import type { GameRecord } from '@dnd/game-core/types';
import { resolveRejoinSession } from '@dnd/game-core/player/playerReclaim';
import { CLAIM_TIMEOUT_MS } from './constants';
import { withTimeout } from './timeouts';

export type StartedGameRejoinResult =
    | { type: 'full'; message: string }
    | { type: 'ready'; slotIndex: number; claimId: string }
    | { type: 'pickPlayer'; fullGame: GameRecord; availableSlots: number[]; claimId: string };

export function resolveStartedGameRejoin(
    fullGame: GameRecord,
    savedSlot: number | null,
    savedClaimId: string | null,
    newClaimId: string
): StartedGameRejoinResult {
    const resolution = resolveRejoinSession(fullGame, savedSlot, savedClaimId, newClaimId);
    if (resolution.type === 'full') {
        return {
            type: 'full',
            message: 'Every adventurer is already connected from another browser.'
        };
    }
    if (resolution.type === 'ready') {
        return {
            type: 'ready',
            slotIndex: resolution.slotIndex,
            claimId: resolution.claimId
        };
    }
    return {
        type: 'pickPlayer',
        fullGame,
        availableSlots: resolution.availableSlots,
        claimId: resolution.claimId
    };
}

export type ClaimSlotDeps = {
    claimPlayerSlot: (
        gameId: string,
        slotIndex: number,
        claimId: string
    ) => Promise<{ claimId: string; game: GameRecord }>;
};

export type ClaimSlotResult = {
    claimId: string;
    game: GameRecord;
    playerName: string;
};

export async function claimPlayerSlot(
    gameId: string,
    slotIndex: number,
    claimId: string,
    sourceGame: GameRecord | null | undefined,
    deps: ClaimSlotDeps
): Promise<ClaimSlotResult> {
    const player = sourceGame?.players.find(x => x.slotIndex === slotIndex);
    const result = await withTimeout(
        deps.claimPlayerSlot(gameId, slotIndex, claimId),
        CLAIM_TIMEOUT_MS,
        'Claiming your character timed out. Please try again.'
    );
    return {
        claimId: result.claimId,
        game: result.game,
        playerName: player?.name ?? ''
    };
}
