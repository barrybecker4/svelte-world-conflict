import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { TankBattleRoomClient, isRoomWorkerUnreachable } from '$lib/server/room/TankBattleRoomClient';
import { handleApiError, withRetry } from '$lib/server/api-utils';
import type { TankInput } from '$lib/game/entities/gameTypes';

/** Input via room worker HTTP, or KV fallback when room worker is down. */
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

        const normalized: TankInput = {
            rotateLeft: !!input.rotateLeft,
            rotateRight: !!input.rotateRight,
            thrustForward: !!input.thrustForward,
            thrustReverse: !!input.thrustReverse,
            fire: !!input.fire
        };

        const gameStorage = GameStorage.create(platform!);

        if (await gameStorage.isRoomSimulating(gameId)) {
            try {
                await TankBattleRoomClient.create(platform).sendInput(
                    gameId,
                    slotIndex,
                    normalized as unknown as Record<string, boolean>
                );
                return json({ success: true });
            } catch (error) {
                if (!isRoomWorkerUnreachable(error)) {
                    throw error;
                }
            }
        }

        await withRetry(async () => {
            await gameStorage.applyActiveInputToKv(gameId, slotIndex, normalized);
        }, { operationName: 'input' });

        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'processing input');
    }
};
