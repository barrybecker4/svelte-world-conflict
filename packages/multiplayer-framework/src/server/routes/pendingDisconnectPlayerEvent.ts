import {
    clearPendingPlayerSeat,
    type PendingGameLike,
    type PendingSeatPlayer,
    type PlayerEventPayload
} from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { GameRecordLoadSaveStorage } from './namedSeatLobbyStorage';

export type PendingDisconnectStorageLike<TGame> = GameRecordLoadSaveStorage<TGame>;

export type CreatePendingDisconnectPlayerEventHandlerOptions<
    TPlatform,
    TGame extends PendingGameLike
> = {
    createStorage: (platform: TPlatform) => PendingDisconnectStorageLike<TGame>;
    emptySeatForSlot: (slotIndex: number, existing: PendingSeatPlayer) => PendingSeatPlayer;
    notifyLobbyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    handleError?: (error: unknown) => Response;
};

type PlayerEventRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

export function createPendingDisconnectPlayerEventHandler<
    TPlatform,
    TGame extends PendingGameLike
>(options: CreatePendingDisconnectPlayerEventHandlerOptions<TPlatform, TGame>) {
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
