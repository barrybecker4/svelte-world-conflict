import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, withRetry } from '$lib/server/api-utils';
import type { TankInput } from '$lib/game/entities/gameTypes';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            slotIndex?: number;
            input?: Partial<TankInput>;
        };

        const { slotIndex, input } = body;
        if (slotIndex === undefined || !input) {
            return json({ error: 'slotIndex and input required' }, { status: 400 });
        }

        await withRetry(async () => {
            const gameStorage = GameStorage.create(platform!);
            const gameRecord = await gameStorage.loadGame(gameId);

            if (!gameRecord?.gameState || gameRecord.status !== 'ACTIVE') {
                throw new Error('Game not active');
            }

            const expectedLastUpdateAt = gameRecord.lastUpdateAt;
            const tank = gameRecord.gameState.tanks[slotIndex];
            if (!tank?.alive) {
                return;
            }

            tank.input = {
                rotateLeft: !!input.rotateLeft,
                rotateRight: !!input.rotateRight,
                thrustForward: !!input.thrustForward,
                thrustReverse: !!input.thrustReverse,
                fire: !!input.fire
            };
            if (input.fire) {
                tank.firePressed = true;
            }

            await gameStorage.saveGame(gameRecord, expectedLastUpdateAt);
        }, { operationName: 'input' });

        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'processing input');
    }
};
