import {
    clearPendingPlayerSeat,
    parsePlayerSlotFromId,
    type PendingGameLike,
    type PendingSeatPlayer,
    type PlayerEventPayload
} from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { GameRecordLoadSaveStorage } from './namedSeatLobbyStorage';
import type { LeaveGameRecordLike, LeaveGameStorageLike } from './leavePendingGame';

export type PendingDisconnectStorageLike<TGame> = GameRecordLoadSaveStorage<TGame>;

export type CreatePendingDisconnectPlayerEventHandlerOptions<TPlatform, TGame extends PendingGameLike> = {
    createStorage: (platform: TPlatform) => PendingDisconnectStorageLike<TGame>;
    emptySeatForSlot: (slotIndex: number, existing: PendingSeatPlayer) => PendingSeatPlayer;
    notifyLobbyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    handleError?: (error: unknown) => Response;
};

export type CreateArenaPendingDisconnectPlayerEventHandlerOptions<TPlatform, TGame extends LeaveGameRecordLike> = {
    createStorage: (platform: TPlatform) => LeaveGameStorageLike<TGame>;
    notifyLobbyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    /** Optional arena wire event after the seat is cleared. */
    playerLeft?: (gameId: string, playerId: string, game: TGame) => Promise<void>;
    handleError?: (error: unknown) => Response;
};

type PlayerEventRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

export function createPendingDisconnectPlayerEventHandler<TPlatform, TGame extends PendingGameLike>(
    options: CreatePendingDisconnectPlayerEventHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: PlayerEventRequest): Promise<Response> => {
        try {
            const { gameId } = params;
            if (!gameId) {
                return jsonResponse({ error: 'Game ID is required' }, 400);
            }

            const body = (await request.json()) as PlayerEventPayload;
            if (body.type !== 'disconnect') {
                return jsonResponse({ ok: true });
            }

            const playerId = body.playerId;
            if (playerId === undefined || playerId === null) {
                return jsonResponse({ ok: true });
            }

            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));
            const game = await storage.loadGame(gameId);
            if (!game) {
                return jsonResponse({ ok: true });
            }

            const { game: updatedGame, changed } = clearPendingPlayerSeat(
                game,
                String(playerId),
                options.emptySeatForSlot
            );

            if (!changed) {
                return jsonResponse({ ok: true });
            }

            await storage.saveGame(updatedGame);
            await options.notifyLobbyRosterChange(updatedGame, false);

            return jsonResponse({ ok: true });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}

/**
 * Arena pending disconnect: frees the Open seat via removePlayerFromGame (slot config),
 * then dual-channel notifies like leave. Used by Web Hockey / Snake / tank-style lobbies.
 */
export function createArenaPendingDisconnectPlayerEventHandler<TPlatform, TGame extends LeaveGameRecordLike>(
    options: CreateArenaPendingDisconnectPlayerEventHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: PlayerEventRequest): Promise<Response> => {
        try {
            const { gameId } = params;
            if (!gameId) {
                return jsonResponse({ error: 'Game ID is required' }, 400);
            }

            const body = (await request.json()) as PlayerEventPayload;
            if (body.type !== 'disconnect') {
                return jsonResponse({ ok: true });
            }

            const playerId = body.playerId;
            if (playerId === undefined || playerId === null) {
                return jsonResponse({ ok: true });
            }

            const slotIndex = parsePlayerSlotFromId(String(playerId));
            if (slotIndex === null) {
                return jsonResponse({ ok: true });
            }

            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));
            const before = await storage.loadGame(gameId);
            if (!before || before.status !== 'PENDING') {
                return jsonResponse({ ok: true });
            }

            const removed = await storage.removePlayerFromGame(gameId, slotIndex);
            if (!removed) {
                return jsonResponse({ ok: true });
            }

            const gameRecord = await storage.loadGame(gameId);
            if (gameRecord) {
                if (options.playerLeft) {
                    await options.playerLeft(gameId, String(slotIndex), gameRecord);
                }
                if (gameRecord.status === 'PENDING') {
                    await options.notifyLobbyRosterChange(gameRecord, false);
                }
            }

            return jsonResponse({ ok: true });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}
