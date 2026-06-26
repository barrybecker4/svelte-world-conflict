import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { TankBattleRoomClient, isRoomWorkerUnreachable } from '$lib/server/room/TankBattleRoomClient';
import { handleApiError } from '$lib/server/api-utils';
import type { TankInput } from '$lib/game/entities/gameTypes';

/** Input via room worker HTTP. ACTIVE games require the tank-battle room DO. */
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

        if (!(await gameStorage.isRoomSimulating(gameId))) {
            return json(
                {
                    error: 'Tank battle room is not running for this game. Start the room worker (npm run dev -w tank-battle).'
                },
                { status: 503 }
            );
        }

        try {
            await TankBattleRoomClient.create(platform).sendInput(
                gameId,
                slotIndex,
                normalized as unknown as Record<string, boolean>
            );
            return json({ success: true });
        } catch (error) {
            if (isRoomWorkerUnreachable(error)) {
                return json(
                    {
                        error: 'Tank battle room worker unreachable. Run npm run dev -w tank-battle and retry.'
                    },
                    { status: 503 }
                );
            }
            throw error;
        }
    } catch (error) {
        return handleApiError(error, 'processing input');
    }
};
