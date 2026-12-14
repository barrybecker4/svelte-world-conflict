import {
    findJoinSlotForPlayer,
    isPendingVersionConflict,
    joinPendingGameWithRetry,
    validatePlayerNameNotDuplicate,
    type PendingConfigurationLike,
    type PlayerLike
} from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type JoinPendingPlayerLike = {
    slotIndex: number;
    name?: string | null;
};

export type JoinPendingGameLike = {
    status: string;
    players: JoinPendingPlayerLike[];
    pendingConfiguration?: PendingConfigurationLike;
};

export type AddPlayerFromRecordResult = { ok: true } | { ok: false; error: string };

export type JoinPendingGameStorage<TGame extends JoinPendingGameLike, TPlayer> = {
    loadGame(gameId: string): Promise<TGame | null>;
    addPlayerToGameFromRecord(game: TGame, player: TPlayer, slotIndex: number): Promise<AddPlayerFromRecordResult>;
    /** Rolls back a seat claim when auto-start fails after join. */
    removePlayerFromGame(gameId: string, slotIndex: number): Promise<boolean>;
    canGameStart(gameId: string): Promise<boolean>;
};

export type StartPendingGameResult<TGame> = {
    success: boolean;
    gameState?: unknown;
    /** Activated game record for Waiting room notify when start succeeds. */
    game?: TGame;
};

export type CreateJoinPendingGameHandlerOptions<
    TPlatform,
    TGame extends JoinPendingGameLike,
    TPlayer extends JoinPendingPlayerLike
> = {
    createStorage: (platform: TPlatform) => JoinPendingGameStorage<TGame, TPlayer>;
    createPlayer: (playerName: string, slotIndex: number) => TPlayer;
    /**
     * Activate a full lobby. Must not notify — the handler owns ADR 0011
     * `notifyRosterChange` after success (or hard-fails with seat rollback if start fails).
     */
    startGame: (
        gameId: string,
        storage: JoinPendingGameStorage<TGame, TPlayer>
    ) => Promise<StartPendingGameResult<TGame>>;
    /** ADR 0011 dual-channel Seam (`notifyLobbyRosterChange`). */
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    /**
     * Optional arena wire event (`playerJoined`). Dual-channel Waiting room notify
     * still goes through `notifyRosterChange`. Called only when the seat stays claimed.
     */
    playerJoined?: (gameId: string, player: TPlayer) => Promise<void>;
    /**
     * When true (default), filling the last open seat auto-starts the match.
     * Party lobbies (Web Hockey / Snake group start) set false so only the host Start begins play.
     */
    autoStartWhenFull?: boolean;
    handleError?: (error: unknown) => Response;
    maxAttempts?: number;
};

type JoinPendingRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

type JoinSuccessResult<TPlayer> = {
    player: TPlayer;
    gameStarted: boolean;
    gameState?: unknown;
    canStart: boolean;
};

/**
 * Join a pending configured-slot arena game (tank / space / warfront).
 * Auto-starts when the lobby is full unless `autoStartWhenFull` is false;
 * hard-fails and rolls back the seat if start fails.
 */
export function createJoinPendingGameHandler<
    TPlatform,
    TGame extends JoinPendingGameLike,
    TPlayer extends JoinPendingPlayerLike
>(options: CreateJoinPendingGameHandlerOptions<TPlatform, TGame, TPlayer>) {
    const autoStartWhenFull = options.autoStartWhenFull !== false;

    return async ({ params, request, platform }: JoinPendingRequest): Promise<Response> => {
        try {
            const { gameId } = params;
            const body = (await request.json()) as { playerName?: string };
            const playerName = body.playerName?.trim();

            if (!playerName) {
                return jsonResponse({ error: 'Player name is required' }, 400);
            }

            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));

            const joinOutcome = await joinPendingGameWithRetry<JoinSuccessResult<TPlayer>>({
                gameId: gameId!,
                maxAttempts: options.maxAttempts,
                attempt: async () => {
                    const gameRecord = await storage.loadGame(gameId!);

                    if (!gameRecord) {
                        return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
                    }
                    if (gameRecord.status !== 'PENDING') {
                        return {
                            outcome: 'fail',
                            error: 'Game is not accepting new players',
                            statusCode: 400
                        };
                    }

                    const nameValidation = validatePlayerNameNotDuplicate(
                        playerName,
                        gameRecord.players as PlayerLike[]
                    );
                    if (!nameValidation.valid) {
                        return {
                            outcome: 'fail',
                            error: nameValidation.error ?? 'Invalid name',
                            statusCode: 400
                        };
                    }

                    const slotIndex = findJoinSlotForPlayer(
                        gameRecord.pendingConfiguration,
                        gameRecord.players,
                        playerName
                    );
                    if (slotIndex < 0) {
                        return { outcome: 'fail', error: 'Game is full', statusCode: 400 };
                    }

                    const slot = gameRecord.pendingConfiguration?.playerSlots?.find(s => s.slotIndex === slotIndex);
                    if (!slot || slot.type !== 'Open') {
                        return { outcome: 'retry', reason: 'slot_taken' };
                    }
                    if (gameRecord.players.some(p => p.slotIndex === slotIndex)) {
                        return { outcome: 'retry', reason: 'slot_taken' };
                    }

                    const player = options.createPlayer(playerName, slotIndex);
                    let joinResult: AddPlayerFromRecordResult;
                    try {
                        joinResult = await storage.addPlayerToGameFromRecord(gameRecord, player, slotIndex);
                    } catch (error) {
                        if (isPendingVersionConflict(error)) {
                            return { outcome: 'retry', reason: 'version_conflict' };
                        }
                        throw error;
                    }
                    if (!joinResult.ok) {
                        if (
                            joinResult.error.toLowerCase().includes('taken') ||
                            joinResult.error.toLowerCase().includes('open')
                        ) {
                            return { outcome: 'retry', reason: 'slot_taken' };
                        }
                        return { outcome: 'fail', error: joinResult.error, statusCode: 400 };
                    }

                    const savedPlayer =
                        (gameRecord.players.find(p => p.slotIndex === slotIndex && p.name === playerName) as
                            TPlayer | undefined) ?? player;

                    const canStart = await storage.canGameStart(gameId!);

                    if (canStart && autoStartWhenFull) {
                        const startResult = await options.startGame(gameId!, storage);
                        if (startResult.success) {
                            if (options.playerJoined) {
                                await options.playerJoined(gameId!, savedPlayer);
                            }
                            const startedGame = startResult.game ?? (await storage.loadGame(gameId!));
                            if (startedGame) {
                                await options.notifyRosterChange(startedGame, true);
                            }
                            return {
                                outcome: 'success',
                                result: {
                                    player: savedPlayer,
                                    gameStarted: true,
                                    gameState: startResult.gameState,
                                    canStart: true
                                }
                            };
                        }

                        // Seat was claimed but activate failed — free it so the lobby
                        // is not left with a stuck open-slot claim and a failed join.
                        await storage.removePlayerFromGame(gameId!, slotIndex);
                        return {
                            outcome: 'fail',
                            error: 'Joined but failed to start the full game. The seat was released — try again.',
                            statusCode: 400
                        };
                    }

                    if (options.playerJoined) {
                        await options.playerJoined(gameId!, savedPlayer);
                    }

                    const updatedGame = await storage.loadGame(gameId!);
                    if (updatedGame) {
                        await options.notifyRosterChange(updatedGame, false);
                    }

                    return {
                        outcome: 'success',
                        result: {
                            player: savedPlayer,
                            gameStarted: false,
                            canStart
                        }
                    };
                }
            });

            if (!joinOutcome.ok) {
                return jsonResponse({ error: joinOutcome.error }, joinOutcome.statusCode);
            }

            const { player, gameStarted, gameState, canStart } = joinOutcome.result;

            if (gameStarted) {
                return jsonResponse({
                    success: true,
                    player,
                    gameStarted: true,
                    gameState,
                    message: `Joined and started game ${gameId}`
                });
            }

            return jsonResponse({
                success: true,
                player,
                canStart,
                gameStarted: false,
                message: `Joined game ${gameId} at slot ${player.slotIndex}`
            });
        } catch (error) {
            if (options.handleError) {
                return options.handleError(error);
            }
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}
