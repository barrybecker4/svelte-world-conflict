import { isPendingVersionConflict, RemoteVersionConflictError } from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { GameRecordLoadSaveStorage } from './namedSeatLobbyStorage';

export type HostStartStorageLike<TGame> = GameRecordLoadSaveStorage<TGame>;

export type HostStartGameLike = {
    status: string;
    hostSlotIndex: number;
    lastUpdateAt?: number;
};

export type CreateHostStartHandlerOptions<TPlatform, TGame extends HostStartGameLike> = {
    createStorage: (platform: TPlatform) => HostStartStorageLike<TGame>;
    canStart: (game: TGame) => boolean;
    activate: (game: TGame, now: number) => void;
    redactGame: (game: TGame, hostSlot: number) => unknown;
    /** ADR 0011 started branch — same Seam as join/disconnect (`notifyLobbyRosterChange`). */
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    onStarted?: (ctx: { game: TGame; platform: TPlatform }) => Promise<void>;
    notReadyError?: string;
    handleError?: (error: unknown) => Response;
};

type HostStartRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

export function createHostStartHandler<TPlatform, TGame extends HostStartGameLike>(
    options: CreateHostStartHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: HostStartRequest): Promise<Response> => {
        try {
            const validPlatform = requirePlatform(platform as TPlatform | undefined);
            const { gameId } = params;
            const body = (await request.json()) as { playerSlotIndex?: number };
            const slot = body.playerSlotIndex;

            const storage = options.createStorage(validPlatform);
            const game = await storage.loadGame(gameId!);
            if (!game) {
                return jsonResponse({ error: 'Game not found' }, 404);
            }
            if (game.status !== 'PENDING') {
                return jsonResponse({ error: 'Game already started' }, 400);
            }
            if (typeof slot !== 'number' || slot !== game.hostSlotIndex) {
                return jsonResponse({ error: 'Only the host can start the game' }, 403);
            }
            if (!options.canStart(game)) {
                return jsonResponse(
                    {
                        error:
                            options.notReadyError ?? 'At least one player is required to start'
                    },
                    400
                );
            }

            const version = game.lastUpdateAt;
            const now = Date.now();
            options.activate(game, now);

            await storage.saveGame(game, version);

            if (options.onStarted) {
                await options.onStarted({ game, platform: validPlatform });
            }

            await options.notifyRosterChange(game, true);

            return jsonResponse({ success: true, game: options.redactGame(game, slot) });
        } catch (error) {
            if (isPendingVersionConflict(error) || error instanceof RemoteVersionConflictError) {
                return jsonResponse({ error: 'Game changed before start. Please refresh.' }, 409);
            }
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}
