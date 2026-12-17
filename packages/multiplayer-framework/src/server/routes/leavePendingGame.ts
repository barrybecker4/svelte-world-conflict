import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type LeaveGameRecordLike = {
    status: string;
};

export type LeaveGameStorageLike<TGame extends LeaveGameRecordLike> = {
    removePlayerFromGame(gameId: string, slotIndex: number): Promise<boolean>;
    loadGame(gameId: string): Promise<TGame | null>;
    /** Optional — used when `isAbandoned` decides the waiting room should be deleted. */
    deleteGame?(gameId: string): Promise<void>;
};

export type CreateLeavePendingGameHandlerOptions<TPlatform, TGame extends LeaveGameRecordLike> = {
    createStorage: (platform: TPlatform) => LeaveGameStorageLike<TGame>;
    /** ADR 0011 pending branch — dual-channel when status is still PENDING. */
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    /**
     * Optional arena wire event (`playerLeft`). Dual-channel Waiting room notify still
     * goes through `notifyRosterChange` when PENDING.
     */
    playerLeft?: (gameId: string, playerId: string, game: TGame) => Promise<void>;
    /**
     * When true after a leave, delete the game instead of notifying a roster update.
     * Requires `storage.deleteGame`.
     */
    isAbandoned?: (game: TGame) => boolean;
    /** Called after a successful abandon delete (e.g. lobbyGameRemoved). */
    onAbandoned?: (gameId: string) => Promise<void>;
    handleError?: (error: unknown) => Response;
};

type LeaveRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

/**
 * Leave a pending (or otherwise leave-able) game by slot index.
 * Used by arena twins (space-war / tank-battle / warfront).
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
                if (options.isAbandoned?.(gameRecord) && storage.deleteGame) {
                    await storage.deleteGame(gameId);
                    await options.onAbandoned?.(gameId);
                    return jsonResponse({ success: true, gameDeleted: true });
                }

                if (options.playerLeft) {
                    await options.playerLeft(gameId, String(slotIndex), gameRecord);
                }
                if (gameRecord.status === 'PENDING') {
                    await options.notifyRosterChange(gameRecord, false);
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
