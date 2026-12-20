import {
    bumpPendingLastUpdateAt,
    findFirstEmptyNamedSeat,
    findPlayerSlotByName,
    isPendingVersionConflict,
    joinPendingGameWithRetry,
    RemoteVersionConflictError,
    validatePlayerNameNotDuplicate,
    type PlayerLike
} from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { NamedSeatLobbyStorage } from './namedSeatLobbyStorage';

export type PendingNamedSeatPlayer = {
    slotIndex: number;
    name?: string | null;
    isAI?: boolean;
};

export type PendingNamedSeatGame = {
    status: string;
    players: PendingNamedSeatPlayer[];
    lastUpdateAt?: number;
};

export type NamedSeatJoinStorage<TGame extends PendingNamedSeatGame> = NamedSeatLobbyStorage<TGame>;

export type NamedSeatJoinVerifyMode = 'in_memory' | 're_read';

export type NamedSeatRejoinResult<TPlayer> = {
    player: TPlayer;
    joinSlot: number;
};

export type CreateNamedSeatJoinHandlerOptions<TPlatform, TGame extends PendingNamedSeatGame, TPlayer> = {
    createStorage: (platform: TPlatform) => NamedSeatJoinStorage<TGame>;
    applyJoin: (game: TGame, playerName: string, joinSlot: number) => TPlayer;
    redactForResponse: (game: TGame, joinSlot: number, started: boolean) => unknown;
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    maxAttempts?: number;
    verifyMode?: NamedSeatJoinVerifyMode;
    allowRejoinOnActive?: (game: TGame, playerName: string) => NamedSeatRejoinResult<TPlayer> | null;
    onSuccess?: (ctx: { game: TGame; platform: TPlatform; joinSlot: number; player: TPlayer }) => Promise<void>;
};

type NamedSeatJoinRequest = {
    params: { gameId?: string };
    request: Request;
    platform: unknown;
};

export function createNamedSeatJoinHandler<TPlatform, TGame extends PendingNamedSeatGame, TPlayer>(
    options: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>
) {
    return async ({ params, request, platform }: NamedSeatJoinRequest): Promise<Response> => {
        try {
            const validPlatform = requirePlatform(platform as TPlatform | undefined);
            const { gameId } = params;
            const body = (await request.json()) as { playerName?: string; slotIndex?: number };
            const playerName = (body.playerName ?? '').trim();
            if (!playerName) {
                return jsonResponse({ error: 'Player name is required' }, 400);
            }
            if (body.slotIndex !== undefined && (!Number.isSafeInteger(body.slotIndex) || body.slotIndex < 0)) {
                return jsonResponse({ error: 'Invalid seat' }, 400);
            }
            const preferredSlot = body.slotIndex ?? null;

            const storage = options.createStorage(validPlatform);
            const verifyMode = options.verifyMode ?? 'in_memory';

            const joinOutcome = await joinPendingGameWithRetry<{
                newPlayer: TPlayer;
                updatedGame: TGame;
                joinSlot: number;
                resumed?: boolean;
            }>({
                gameId: gameId!,
                maxAttempts: options.maxAttempts,
                attempt: async () => {
                    const game = await storage.loadLobbyGame(gameId!);
                    if (!game) {
                        return { outcome: 'fail', error: 'Game not found', statusCode: 404 };
                    }

                    if (game.status !== 'PENDING') {
                        if (options.allowRejoinOnActive && game.status === 'ACTIVE') {
                            const rejoin = options.allowRejoinOnActive(game, playerName);
                            if (rejoin) {
                                return {
                                    outcome: 'success',
                                    result: {
                                        newPlayer: rejoin.player,
                                        updatedGame: game,
                                        joinSlot: rejoin.joinSlot,
                                        resumed: true
                                    }
                                };
                            }
                        }
                        return {
                            outcome: 'fail',
                            error: 'Game has already started or ended',
                            statusCode: 400
                        };
                    }

                    // Hybrid KV/DO reads can briefly return a record without roster (incomplete remote).
                    if (!Array.isArray(game.players)) {
                        return {
                            outcome: 'fail',
                            error: 'Game roster unavailable',
                            statusCode: 503
                        };
                    }

                    const validation = validatePlayerNameNotDuplicate(
                        playerName,
                        game.players.filter(p => p.name) as PlayerLike[]
                    );
                    if (!validation.valid) {
                        return {
                            outcome: 'fail',
                            error: validation.error ?? 'Invalid name',
                            statusCode: 400
                        };
                    }

                    let joinSlot: number;
                    if (preferredSlot !== null) {
                        const preferred = game.players.find(p => p.slotIndex === preferredSlot);
                        if (!preferred) {
                            return { outcome: 'fail', error: 'Invalid seat', statusCode: 400 };
                        }
                        if (preferred.isAI || preferred.name?.trim()) {
                            return { outcome: 'fail', error: 'That seat is taken', statusCode: 409 };
                        }
                        joinSlot = preferredSlot;
                    } else {
                        joinSlot = findFirstEmptyNamedSeat(
                            game.players.filter(p => !p.isAI) as Array<{ slotIndex: number; name?: string }>
                        );
                        if (joinSlot < 0) {
                            return { outcome: 'fail', error: 'Game is full', statusCode: 400 };
                        }
                    }

                    const seatPlayer = game.players.find(p => p.slotIndex === joinSlot);
                    if (seatPlayer?.name?.trim()) {
                        return { outcome: 'retry', reason: 'slot_taken' };
                    }

                    const versionAtLoad = game.lastUpdateAt;
                    const newPlayer = options.applyJoin(game, playerName, joinSlot);

                    try {
                        bumpPendingLastUpdateAt(game as TGame & { lastUpdateAt: number });
                        await storage.saveGame(game, versionAtLoad);
                    } catch (error) {
                        if (isPendingVersionConflict(error) || error instanceof RemoteVersionConflictError) {
                            return { outcome: 'retry', reason: 'version_conflict' };
                        }
                        throw error;
                    }

                    if (verifyMode === 're_read') {
                        const verified = await storage.loadLobbyGame(gameId!);
                        const joinedPlayer = verified?.players.find(
                            p => p.slotIndex === joinSlot && p.name === playerName
                        );
                        if (!joinedPlayer) {
                            return { outcome: 'retry', reason: 'stale_read' };
                        }
                        return {
                            outcome: 'success',
                            result: {
                                newPlayer,
                                updatedGame: verified as TGame,
                                joinSlot
                            }
                        };
                    }

                    const joinedPlayer = game.players.find(p => p.slotIndex === joinSlot && p.name === playerName);
                    if (!joinedPlayer) {
                        return { outcome: 'fail', error: 'Join failed', statusCode: 500 };
                    }

                    return {
                        outcome: 'success',
                        result: {
                            newPlayer,
                            updatedGame: game,
                            joinSlot
                        }
                    };
                }
            });

            if (!joinOutcome.ok) {
                return jsonResponse({ error: joinOutcome.error }, joinOutcome.statusCode);
            }

            const { newPlayer, updatedGame, joinSlot } = joinOutcome.result;
            const started = updatedGame.status === 'ACTIVE';

            if (options.onSuccess) {
                await options.onSuccess({
                    game: updatedGame,
                    platform: validPlatform,
                    joinSlot,
                    player: newPlayer
                });
            }

            if (!joinOutcome.result.resumed) await options.notifyRosterChange(updatedGame, started);

            return jsonResponse({
                success: true,
                player: newPlayer,
                game: options.redactForResponse(updatedGame, joinSlot, started)
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            return jsonResponse({ error: message }, 500);
        }
    };
}

export { findPlayerSlotByName };
