import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type LeaveGameRecordLike = {
    status: string;
    players?: Array<{ slotIndex: number; isAI?: boolean }>;
};

export type LeaveGameStorageLike<TGame extends LeaveGameRecordLike> = {
    removePlayerFromGame(gameId: string, slotIndex: number): Promise<boolean>;
    loadGame(gameId: string): Promise<TGame | null>;
    /** Used when no seated humans remain in the waiting room. */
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
     * Override the default abandonment rule (no human players remain).
     */
    isAbandoned?: (game: TGame) => boolean;
    /** Publish closure to the room and remove it from the lobby after deletion. */
    onAbandoned?: (gameId: string) => Promise<void>;
    handleError?: (error: unknown) => Response;
};

type LeaveRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

/** Shared by explicit leave and pending arena disconnects. */
export async function finishArenaLeave<TGame extends LeaveGameRecordLike>(
    storage: LeaveGameStorageLike<TGame>,
    gameId: string,
    slotIndex: number,
    options: Pick<
        CreateLeavePendingGameHandlerOptions<unknown, TGame>,
        'notifyRosterChange' | 'playerLeft' | 'isAbandoned' | 'onAbandoned'
    >
): Promise<{ gameDeleted?: boolean }> {
    const game = await storage.loadGame(gameId);
    if (!game) return {};

    if (game.status === 'PENDING' && storage.deleteGame) {
        const abandoned = options.isAbandoned?.(game) ?? game.players?.every(p => p.isAI);
        if (abandoned) {
            await storage.deleteGame(gameId);
            await options.onAbandoned?.(gameId);
            return { gameDeleted: true };
        }
    }

    await options.playerLeft?.(gameId, String(slotIndex), game);
    if (game.status === 'PENDING') {
        await options.notifyRosterChange(game, false);
    }
    return {};
}

export function createLeavePendingGameHandler<TPlatform, TGame extends LeaveGameRecordLike>(
    options: CreateLeavePendingGameHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: LeaveRequest): Promise<Response> => {
        try {
            const body = (await request.json()) as { slotIndex?: number };
            const { slotIndex } = body;

            if (slotIndex === undefined || !Number.isSafeInteger(slotIndex) || slotIndex < 0) {
                return jsonResponse({ error: 'Slot index required' }, 400);
            }

            const gameId = params.gameId!;
            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));
            const success = await storage.removePlayerFromGame(gameId, slotIndex);

            if (!success) {
                return jsonResponse({ error: 'Failed to leave game' }, 400);
            }

            const result = await finishArenaLeave(storage, gameId, slotIndex, options);
            return jsonResponse({ success: true, ...result });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}
