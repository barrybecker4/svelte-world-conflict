import { goto } from '$app/navigation';
import { playPath } from 'shared-ui';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { buildCreateGameRequest, type CreateGameFormState } from './createGameRequest';
import { getClientErrorMessage, persistSlotClaim } from '#lib/client/game/slotClaimNavigation.js';

export async function createGameAndNavigate(form: CreateGameFormState, claimId: string): Promise<void> {
    const request = buildCreateGameRequest(form, claimId);
    const result = await GameApiClient.createGame(request);
    persistSlotClaim(
        result.gameId,
        { playerSlotIndex: result.playerSlotIndex, claimId: result.claimId },
        request.playerSetup
    );
    await goto(playPath(result.gameId));
}

export function getCreateGameErrorMessage(error: unknown): string {
    return getClientErrorMessage(error, 'Failed to create game');
}
