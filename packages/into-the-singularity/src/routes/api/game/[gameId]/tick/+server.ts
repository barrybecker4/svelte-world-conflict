import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getWinnerCompanyName } from '$lib/server/game/lifecycle/getWinnerCompanyName';
import { buildTickResponsePayload, getSerializedStateForResponse } from '$lib/server/routes/tickResponse';
import { getUpdatedGameAfterTick } from '$lib/server/routes/tickProcessResult';
import { handleGameIdRoute } from '$lib/server/routes/gameRouteShell';

export const POST: RequestHandler = handleGameIdRoute('processing game tick', async ({ gameId, platform }) => {
    const storage = GameStorage.create(platform);
    const updatedGame = await getUpdatedGameAfterTick(gameId, storage);
    const stateChanged = updatedGame !== null;
    const serializedState = getSerializedStateForResponse(updatedGame);
    const winnerCompanyName = updatedGame ? getWinnerCompanyName(updatedGame) : null;
    const payload = buildTickResponsePayload(stateChanged, updatedGame, serializedState, winnerCompanyName);
    return json(payload);
});
