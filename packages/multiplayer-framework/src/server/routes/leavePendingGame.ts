import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type LeaveGameRecordLike = {
    status: string;
};

export type LeaveGameStorageLike<TGame extends LeaveGameRecordLike> = {
    removePlayerFromGame(gameId: string, slotIndex: number): Promise<boolean>;
    loadGame(gameId: string): Promise<TGame | null>;
};

export type CreateLeavePendingGameHandlerOptions<TPlatform, TGame extends LeaveGameRecordLike> = {
    createStorage: (platform: TPlatform) => LeaveGameStorageLike<TGame>;
    notify: {
        playerLeft: (gameId: string, playerId: string, game: TGame) => Promise<void>;
        lobbyGameUpdated: (game: TGame) => Promise<void>;
    };
    handleError?: (error: unknown) => Response;
};

type LeaveRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

/**
 * Leave a pending (or otherwise leave-able) game by slot index.
 * Used by arena twins (space-war / tank-battle).
 */
export function createLeavePendingGameHandler<TPlatform, TGame extends LeaveGameRecordLike>(
    options: CreateLeavePendingGameHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: LeaveRequest): Promise<Response> => {
        try {
            const body = (await request.json()) as { slotIndex?: number };
            const { slotIndex } = body;

            if (slotIndex === undefined) {
                return jsonResponse({ error: 'Slot index required' }, 400);
            }

            const gameId = params.gameId!;
            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));
            const success = await storage.removePlayerFromGame(gameId, slotIndex);

            if (!success) {
                return jsonResponse({ error: 'Failed to leave game' }, 400);
            }

            const gameRecord = await storage.loadGame(gameId);
            if (gameRecord) {
                await options.notify.playerLeft(gameId, String(slotIndex), gameRecord);
                if (gameRecord.status === 'PENDING') {
                    await options.notify.lobbyGameUpdated(gameRecord);
                }
            }

            return jsonResponse({ success: true });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}
