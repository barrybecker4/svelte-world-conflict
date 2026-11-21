import { requirePlatform } from '../platform';
import { jsonResponse } from '../jsonResponse';
import {
    applyClientFinishedGameState,
    claimRematchSeat,
    isSeatedPlayer,
    isRematchSourceReady,
    linkRematchOnSource,
    markRematchArrival,
    mutateGameRecordWithRetry,
    parseRematchBody,
    promoteFinishedToCompleted,
    type GetRematchPlayPhase,
    type LinkRematchData,
    type RematchGameRecordLike,
    type RematchPlayerLike
} from '../../shared';
import type { GameRecordLoadSaveStorage } from './namedSeatLobbyStorage';

export type RematchStorageLike<TGame> = GameRecordLoadSaveStorage<TGame>;

type RematchGameWithId = RematchGameRecordLike & {
    gameId: string;
    players: RematchPlayerLike[];
    pendingConfiguration?: {
        playerSlots?: Array<{ slotIndex: number; type: string; name?: string }>;
    };
};

type RematchRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

export type CreateRematchHandlerOptions<TPlatform, TGame extends RematchGameWithId> = {
    createStorage: (platform: TPlatform) => RematchStorageLike<TGame>;
    generateGameId: () => string;
    createRematchRecord: (
        source: TGame,
        newGameId: string,
        now: number,
        initiatorSlotIndex: number
    ) => TGame;
    redactGame: (game: TGame, slotIndex: number) => unknown;
    /**
     * Play phase for party games that don't use `gameState.phase` (e.g. Word Shake `boggle.phase`).
     * `RESULTS` is treated as finished, same as arena `finished`.
     */
    getPlayPhase?: GetRematchPlayPhase<TGame>;
    /** Called when a new rematch sibling was created (stats, lobby/gameStarted notify). */
    onCreated: (ctx: {
        rematchGame: TGame;
        sourceGame: TGame;
        platform: TPlatform;
        slotIndex: number;
    }) => Promise<void>;
    /** Notify clients watching the completed source that rematchGameId is set. */
    notifySourceUpdated: (sourceGame: TGame, platform: TPlatform) => Promise<void>;
    /** ADR 0011 — notify when a peer claims a rematch seat / lobby starts. */
    notifyRosterChange?: (game: TGame, started: boolean) => Promise<void>;
    /**
     * Activate after Join rematch claims the last seat (same semantics as arrive handler).
     * Optional on standalone rematch handlers; supplied by `createRematchRouteKit`.
     */
    activate?: CreateRematchArriveHandlerOptions<TPlatform, TGame>['activate'];
    activateInPlace?: boolean;
    handleError?: (error: unknown, operation: string) => Response;
};

export type CreateRematchArriveHandlerOptions<TPlatform, TGame extends RematchGameWithId> = {
    createStorage: (platform: TPlatform) => RematchStorageLike<TGame>;
    /**
     * Activate a PENDING rematch after all humans arrived.
     * - Party (`activateInPlace: true`): mutate `game` in place before OCC save.
     * - Arena (`activateInPlace: false`): called after OCC save; may load/start via existing startGame.
     */
    activate: (game: TGame, now: number, storage: RematchStorageLike<TGame>) => Promise<TGame | void> | TGame | void;
    redactGame: (game: TGame, slotIndex: number) => unknown;
    /** ADR 0011 — notify waiting-room + lobby after arrival / start. */
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    /**
     * When true (default), call activate inside the OCC apply before save (sync party activate).
     * Set false when activate loads/saves itself (arena startGame) — then activate runs after OCC.
     */
    activateInPlace?: boolean;
    handleError?: (error: unknown, operation: string) => Response;
};

async function claimSeatOnExistingRematch<TGame extends RematchGameWithId>(
    storage: RematchStorageLike<TGame>,
    rematch: TGame,
    source: TGame,
    slotIndex: number,
    options: {
        notifyRosterChange?: (game: TGame, started: boolean) => Promise<void>;
        activate?: CreateRematchArriveHandlerOptions<unknown, TGame>['activate'];
        activateInPlace?: boolean;
    }
): Promise<TGame> {
    if (rematch.status !== 'PENDING') {
        return rematch;
    }
    const sourcePlayer = source.players.find(p => p.slotIndex === slotIndex);
    if (!sourcePlayer?.name.trim()) {
        return rematch;
    }

    const claimResult = claimRematchSeat(rematch, slotIndex, sourcePlayer as TGame['players'][number]);
    if (claimResult === 'unavailable') {
        return rematch;
    }

    const now = Date.now();
    // Join rematch counts as arrival so the last human can start without a second round-trip.
    const { allArrived } = markRematchArrival(rematch, slotIndex, now);
    rematch.lastUpdateAt = now;

    const activateInPlace = options.activateInPlace !== false;
    if (allArrived && options.activate && activateInPlace) {
        const result = options.activate(rematch, now, storage);
        if (result != null && typeof (result as Promise<unknown>).then === 'function') {
            throw new Error(
                'claimSeatOnExistingRematch: async activate requires activateInPlace: false'
            );
        }
    }

    await storage.saveGame(rematch);

    let game = rematch;
    if (allArrived && options.activate && !activateInPlace && game.status === 'PENDING') {
        const activated = await options.activate(game, now, storage);
        const reloaded = activated ?? (await storage.loadGame(game.gameId));
        if (reloaded) {
            game = reloaded;
        }
    }

    if (options.notifyRosterChange) {
        await options.notifyRosterChange(game, game.status === 'ACTIVE');
    }
    return game;
}

/**
 * POST /api/game/[gameId]/rematch — create or return linked rematch sibling.
 */
export function createRematchHandler<TPlatform, TGame extends RematchGameWithId>(
    options: CreateRematchHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, request, platform }: RematchRequest): Promise<Response> => {
        try {
            const parsed = parseRematchBody(await request.json());
            if (!parsed.ok) {
                return jsonResponse({ error: parsed.error }, parsed.status);
            }
            const slot = parsed.value.playerSlotIndex;
            const clientGameState = parsed.value.gameState;
            const gameId = params.gameId!;

            const plat = requirePlatform(platform as TPlatform | undefined);
            const storage = options.createStorage(plat);
            const getPlayPhase = options.getPlayPhase;

            let existing = await storage.loadGame(gameId);
            if (!existing) {
                return jsonResponse({ error: 'Game not found' }, 404);
            }
            if (!isSeatedPlayer(existing, slot)) {
                return jsonResponse({ error: 'Invalid player slot' }, 403);
            }

            // Arena: Pages may still have ACTIVE mid-game while the client already finished.
            if (!isRematchSourceReady(existing, getPlayPhase) && clientGameState) {
                if (applyClientFinishedGameState(existing, clientGameState, Date.now())) {
                    await storage.saveGame(existing);
                    // Keep the in-memory promoted record — a reload can briefly return stale Shared ACTIVE.
                }
            }
            if (!isRematchSourceReady(existing, getPlayPhase)) {
                return jsonResponse({ error: 'Game is not completed' }, 400);
            }
            if (promoteFinishedToCompleted(existing, Date.now(), getPlayPhase)) {
                await storage.saveGame(existing);
            }

            if (existing.rematchGameId) {
                let rematch = await storage.loadGame(existing.rematchGameId);
                if (rematch) {
                    rematch = await claimSeatOnExistingRematch(
                        storage,
                        rematch,
                        existing,
                        slot,
                        {
                            notifyRosterChange: options.notifyRosterChange,
                            activate: options.activate,
                            activateInPlace: options.activateInPlace
                        }
                    );
                    return jsonResponse({
                        rematchGameId: rematch.gameId,
                        game: rematch.status === 'ACTIVE' ? options.redactGame(rematch, slot) : rematch,
                        created: false
                    });
                }
            }

            const now = Date.now();
            const newGameId = options.generateGameId();
            const candidate = options.createRematchRecord(existing, newGameId, now, slot);
            await storage.saveGame(candidate);

            const outcome = await mutateGameRecordWithRetry<TGame, LinkRematchData>({
                storage,
                gameId,
                apply: game => linkRematchOnSource(game, slot, newGameId, Date.now(), getPlayPhase)
            });

            if (outcome.kind === 'error') {
                return jsonResponse({ error: outcome.error }, outcome.status);
            }
            if (outcome.kind === 'rejected') {
                return jsonResponse({ error: outcome.reason }, 400);
            }

            const rematchGameId = outcome.data.rematchGameId;
            const rematchGame = await storage.loadGame(rematchGameId);
            if (!rematchGame) {
                return jsonResponse({ error: 'Rematch game not found' }, 404);
            }

            if (outcome.data.created) {
                await options.onCreated({
                    rematchGame,
                    sourceGame: outcome.game,
                    platform: plat,
                    slotIndex: slot
                });
                await options.notifySourceUpdated(outcome.game, plat);
            }

            return jsonResponse({
                rematchGameId: rematchGame.gameId,
                game: rematchGame.status === 'ACTIVE' ? options.redactGame(rematchGame, slot) : rematchGame,
                created: outcome.data.created
            });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error, 'creating rematch');
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}

type ArriveData = { allArrived: boolean };

/**
 * POST /api/game/[gameId]/arrive — mark rematch lobby arrival; auto-start when all humans present.
 */
export function createRematchArriveHandler<TPlatform, TGame extends RematchGameWithId>(
    options: CreateRematchArriveHandlerOptions<TPlatform, TGame>
) {
    const activateInPlace = options.activateInPlace !== false;

    return async ({ params, request, platform }: RematchRequest): Promise<Response> => {
        try {
            const parsed = parseRematchBody(await request.json());
            if (!parsed.ok) {
                return jsonResponse({ error: parsed.error }, parsed.status);
            }
            const slot = parsed.value.playerSlotIndex;
            const gameId = params.gameId!;

            const plat = requirePlatform(platform as TPlatform | undefined);
            const storage = options.createStorage(plat);

            const outcome = await mutateGameRecordWithRetry<TGame, ArriveData>({
                storage,
                gameId,
                apply: (game, now) => {
                    if (!isSeatedPlayer(game, slot)) {
                        return { ok: false, status: 403, error: 'Invalid player slot' };
                    }

                    if (game.status === 'ACTIVE' || game.status === 'COMPLETED') {
                        return { ok: true, data: { allArrived: false } };
                    }

                    if (game.status !== 'PENDING') {
                        return { ok: false, status: 400, error: 'Game is not pending' };
                    }

                    const { allArrived } = markRematchArrival(game, slot, now);
                    if (allArrived && activateInPlace) {
                        const result = options.activate(game, now, storage);
                        if (result != null && typeof (result as Promise<unknown>).then === 'function') {
                            throw new Error(
                                'createRematchArriveHandler: async activate requires activateInPlace: false'
                            );
                        }
                    }

                    return { ok: true, data: { allArrived } };
                }
            });

            if (outcome.kind === 'error') {
                return jsonResponse({ error: outcome.error }, outcome.status);
            }
            if (outcome.kind === 'rejected') {
                return jsonResponse({ error: outcome.reason }, 400);
            }

            let game = outcome.game;
            let started = activateInPlace && outcome.data.allArrived && game.status === 'ACTIVE';

            if (!activateInPlace && outcome.data.allArrived && game.status === 'PENDING') {
                const activated = await options.activate(game, Date.now(), storage);
                const reloaded = activated ?? (await storage.loadGame(gameId));
                if (reloaded) {
                    game = reloaded;
                }
                started = game.status === 'ACTIVE';
            }

            await options.notifyRosterChange(game, started);

            return jsonResponse({
                started,
                game: game.status === 'ACTIVE' ? options.redactGame(game, slot) : game
            });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error, 'recording rematch arrival');
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}

export type RematchRouteKit = {
    rematch: ReturnType<typeof createRematchHandler>;
    arrive: ReturnType<typeof createRematchArriveHandler>;
};

export type CreateRematchRouteKitOptions<TPlatform, TGame extends RematchGameWithId> =
    CreateRematchHandlerOptions<TPlatform, TGame> &
        Omit<
            CreateRematchArriveHandlerOptions<TPlatform, TGame>,
            'createStorage' | 'redactGame' | 'handleError'
        > & {
            createStorage: CreateRematchHandlerOptions<TPlatform, TGame>['createStorage'];
            redactGame: CreateRematchHandlerOptions<TPlatform, TGame>['redactGame'];
            handleError?: CreateRematchHandlerOptions<TPlatform, TGame>['handleError'];
        };

export function createRematchRouteKit<TPlatform, TGame extends RematchGameWithId>(
    options: CreateRematchRouteKitOptions<TPlatform, TGame>
): RematchRouteKit {
    return {
        rematch: createRematchHandler({
            ...options,
            notifyRosterChange: options.notifyRosterChange,
            activate: options.activate,
            activateInPlace: options.activateInPlace
        }),
        arrive: createRematchArriveHandler({
            createStorage: options.createStorage,
            activate: options.activate,
            redactGame: options.redactGame,
            notifyRosterChange: options.notifyRosterChange,
            activateInPlace: options.activateInPlace,
            handleError: options.handleError
        })
    };
}
