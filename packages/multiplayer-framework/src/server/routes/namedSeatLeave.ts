import {
    assertPendingVersionUnchanged,
    isPendingVersionConflict,
    RemoteVersionConflictError,
    withPendingGameSaveLock,
    type PendingSeatPlayer,
    type RematchPendingSlotLike
} from '../../shared';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { GameRecordLoadSaveStorage } from './namedSeatLobbyStorage';

export type NamedSeatLeaveGame = {
    status: string;
    lastUpdateAt: number;
    hostSlotIndex?: number;
    players: Array<PendingSeatPlayer & { userId?: string | null }>;
    rematchArrivedSlots?: number[];
    pendingConfiguration?: { playerSlots?: RematchPendingSlotLike[] };
};

export type NamedSeatLeaveStorage<TGame> = GameRecordLoadSaveStorage<TGame> & {
    deleteGame(gameId: string): Promise<void>;
};

export type CreateNamedSeatLeaveHandlerOptions<TPlatform, TGame extends NamedSeatLeaveGame> = {
    createStorage: (platform: TPlatform) => NamedSeatLeaveStorage<TGame>;
    notifyRosterChange: (game: TGame, started: boolean) => Promise<void>;
    notifyClosed: (gameId: string) => Promise<void>;
    handleError?: (error: unknown) => Response;
};

/** Leave the role and color in place. Only arrived humans can inherit a rematch. */
export function releasePendingNamedSeat<TGame extends NamedSeatLeaveGame>(
    game: TGame,
    slotIndex: number,
    now = Date.now()
): { kind: 'invalid' } | { kind: 'close' } | { kind: 'update'; game: TGame } {
    if (game.status !== 'PENDING') return { kind: 'invalid' };
    const seat = game.players.find(p => p.slotIndex === slotIndex);
    if (!seat?.name?.trim() || seat.isAI) return { kind: 'invalid' };

    const eligible = game.players
        .filter(p => p.slotIndex !== slotIndex && !p.isAI && p.name?.trim())
        .map(p => p.slotIndex)
        .filter(slot => !game.rematchArrivedSlots || game.rematchArrivedSlots.includes(slot))
        .sort((a, b) => a - b);
    if (!eligible.length) return { kind: 'close' };

    const host = game.hostSlotIndex ?? 0;
    const next: TGame = {
        ...game,
        hostSlotIndex: eligible.find(slot => slot >= host) ?? eligible[0],
        lastUpdateAt: Math.max(now, game.lastUpdateAt + 1),
        players: game.players.map(player => {
            if (player.slotIndex !== slotIndex) return player;
            const empty = { ...player, name: '' };
            delete empty.userId;
            return empty;
        })
    };
    if (game.rematchArrivedSlots) {
        next.rematchArrivedSlots = game.rematchArrivedSlots.filter(slot => slot !== slotIndex);
    }
    if (game.pendingConfiguration?.playerSlots) {
        next.pendingConfiguration = {
            ...game.pendingConfiguration,
            playerSlots: game.pendingConfiguration.playerSlots.map(slot => {
                if (slot.slotIndex !== slotIndex) return slot;
                const open = { ...slot, type: 'Open' };
                delete open.name;
                delete open.reservedFor;
                return open;
            })
        };
    }
    return { kind: 'update', game: next };
}

type LeaveRequest = { params: { gameId?: string }; request: Request; platform: unknown };

export function createNamedSeatLeaveHandler<TPlatform, TGame extends NamedSeatLeaveGame>(
    options: CreateNamedSeatLeaveHandlerOptions<TPlatform, TGame>,
    mode: 'leave' | 'disconnect' = 'leave'
) {
    return async ({ params, request, platform }: LeaveRequest): Promise<Response> => {
        const disconnect = mode === 'disconnect';
        const ignored = (error: string, status = 400) =>
            disconnect ? jsonResponse({ ok: true }) : jsonResponse({ error }, status);
        try {
            const { gameId } = params;
            if (!gameId) return jsonResponse({ error: 'Game ID is required' }, 400);
            const body = (await request.json().catch(() => null)) as {
                type?: string;
                playerId?: string | number;
                slotIndex?: number;
                playerSlotIndex?: number;
            } | null;
            if (disconnect && body?.type !== 'disconnect') return jsonResponse({ ok: true });
            const id = disconnect ? body?.playerId : (body?.slotIndex ?? body?.playerSlotIndex);
            const slot = disconnect && typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : id;
            if (typeof slot !== 'number' || !Number.isSafeInteger(slot) || slot < 0) {
                return ignored('A valid slot index is required');
            }

            const storage = options.createStorage(requirePlatform(platform as TPlatform | undefined));
            const game = await storage.loadGame(gameId);
            if (!game) return ignored('Game not found', 404);
            const result = releasePendingNamedSeat(game, slot);
            if (result.kind === 'invalid') return ignored('Only a seated human can leave a pending game');

            if (result.kind === 'close') {
                // deleteGame also removes the open-list entry and releases the room code.
                const closed = await withPendingGameSaveLock(gameId, async () => {
                    const current = await storage.loadGame(gameId);
                    assertPendingVersionUnchanged(game.lastUpdateAt, current);
                    if (!current || releasePendingNamedSeat(current, slot).kind !== 'close') return false;
                    await storage.deleteGame(gameId);
                    return true;
                });
                if (!closed) return ignored('The roster changed. Please refresh and try again.', 409);
                await options.notifyClosed(gameId);
            } else {
                await storage.saveGame(result.game, game.lastUpdateAt);
                await options.notifyRosterChange(result.game, false);
            }
            if (disconnect) return jsonResponse({ ok: true });
            return jsonResponse(result.kind === 'close' ? { success: true, gameDeleted: true } : { success: true });
        } catch (error) {
            if (isPendingVersionConflict(error) || error instanceof RemoteVersionConflictError) {
                return jsonResponse({ error: 'The roster changed. Please refresh and try again.' }, 409);
            }
            if (options.handleError) return options.handleError(error);
            return jsonResponse({ error: error instanceof Error ? error.message : 'Failed to leave game' }, 500);
        }
    };
}
