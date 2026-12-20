import { isArenaHost, type PendingConfigurationLike } from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { StartPendingGameResult } from './joinPendingGame';

export type ArenaHostStartPlayerLike = {
    slotIndex: number;
    isAI?: boolean;
};

export type ArenaHostStartGameLike = {
    status: string;
    players: ArenaHostStartPlayerLike[];
    pendingConfiguration?: PendingConfigurationLike;
};

export type ArenaHostStartStorage<TGame extends ArenaHostStartGameLike> = {
    loadPendingGame(gameId: string): Promise<TGame | null>;
};

export type CreateArenaHostStartHandlerOptions<TPlatform, TGame extends ArenaHostStartGameLike> = {
    createStorage: (platform: TPlatform) => ArenaHostStartStorage<TGame>;
    /**
     * Activate a pending game. Must not notify — the handler owns ADR 0011
     * `notifyRosterChange(started=true)` after success.
     */
    startGame: (
        gameId: string,
        storage: ArenaHostStartStorage<TGame>,
        authorizedGame: TGame
    ) => Promise<StartPendingGameResult<TGame>>;
    /** ADR 0011 started branch — same Seam as join/leave (`notifyLobbyRosterChange`). */
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    handleError?: (error: unknown) => Response;
    /**
     * Who may start the pending game. Default: only the current host.
     * Games can widen this, e.g. let any seated human start a rematch early.
     */
    canStartGame?: (game: TGame, playerSlotIndex: number) => boolean;
};

type ArenaHostStartRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

/**
 * Start the same version of the arena lobby that was authorized.
 */
export function createArenaHostStartHandler<TPlatform, TGame extends ArenaHostStartGameLike>(
    options: CreateArenaHostStartHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: ArenaHostStartRequest): Promise<Response> => {
        try {
            const { gameId } = params;
            const body = (await request.json().catch(() => ({}))) as { playerSlotIndex?: number };
            const { playerSlotIndex } = body;

            if (typeof playerSlotIndex !== 'number' || !Number.isSafeInteger(playerSlotIndex) || playerSlotIndex < 0) {
                return jsonResponse({ error: 'playerSlotIndex is required' }, 400);
            }

            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));
            const gameRecord = await storage.loadPendingGame(gameId!);

            if (!gameRecord || gameRecord.status !== 'PENDING') {
                return jsonResponse({ error: 'Game is not pending' }, 400);
            }

            const seated = gameRecord.players.some(p => !p.isAI && p.slotIndex === playerSlotIndex);
            const allowed = (options.canStartGame ?? isArenaHost)(gameRecord, playerSlotIndex);
            if (!seated || !allowed) {
                return jsonResponse({ error: 'Only the host can start the game' }, 403);
            }

            const result = await options.startGame(gameId!, storage, gameRecord);
            if (!result.success || result.game?.status !== 'ACTIVE') {
                return jsonResponse({ error: 'Failed to start game' }, 400);
            }

            await options.notifyRosterChange(result.game, true);

            return jsonResponse({ success: true, gameState: result.gameState });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}
