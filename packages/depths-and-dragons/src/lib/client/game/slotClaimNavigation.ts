import { goto } from '$app/navigation';
import { playPath } from 'shared-ui';
import { createClientStorage } from 'multiplayer-framework/shared';
import type { PlayerSetup } from '@dnd/game-core/types';

const storage = createClientStorage({ prefix: 'dnd_' });

export type SlotClaimResult = {
    playerSlotIndex: number;
    claimId: string;
};

export function getClientErrorMessage(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
}

export function persistSlotClaim(gameId: string, result: SlotClaimResult, playerSetup: PlayerSetup): void {
    storage.saveGameCreator(gameId, {
        playerId: String(result.playerSlotIndex),
        playerSlotIndex: result.playerSlotIndex,
        playerName: playerSetup.characterName,
        claimId: result.claimId
    });
}

export async function persistSlotClaimAndNavigate(
    gameId: string,
    result: SlotClaimResult,
    playerSetup: PlayerSetup
): Promise<void> {
    persistSlotClaim(gameId, result, playerSetup);
    await goto(playPath(gameId));
}
