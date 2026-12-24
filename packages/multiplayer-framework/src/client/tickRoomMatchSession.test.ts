import { describe, expect, it, vi } from 'vitest';
import {
    createTickRoomMatchSession,
    type TickRoomMatchRoomPort,
    type TickRoomMatchSyncPort
} from './tickRoomMatchSession';
import type { ActionSyncApplyResult } from '../shared/sync';
import type { GameActionMessage, GameSnapshotMessage } from '../shared/sync';

type TestState = { phase: string; actionSeq: number; tick?: number; score?: number };
type TestAction = { type: 'tickFrame' } | { type: 'bump'; atTick?: number; scoreDelta?: number };

function createFakeRoom(): TickRoomMatchRoomPort<TestState, TestAction> & {
    emitSnapshot: (msg: GameSnapshotMessage<TestState>) => void;
    emitAction: (msg: GameActionMessage<TestAction>) => void;
    emitConnection: (connected: boolean) => void;
    connected: boolean;
} {
    let snapshotCb: ((msg: GameSnapshotMessage<TestState>) => void) | null = null;
    let actionCb: ((msg: GameActionMessage<TestAction>) => void) | null = null;
    let connectionCb: ((connected: boolean) => void) | null = null;
    const room = {
        connected: false,
        connect: vi.fn(async () => {
            room.connected = true;
            connectionCb?.(true);
        }),
        disconnect: vi.fn(() => {
            room.connected = false;
        }),
        isConnected: vi.fn(() => room.connected),
        startPingInterval: vi.fn(),
        requestSnapshot: vi.fn(),
        submitAction: vi.fn(),
        reportFinished: vi.fn(),
        reportChecksum: vi.fn(),
        onGameSnapshot: vi.fn((cb: (msg: GameSnapshotMessage<TestState>) => void) => {
            snapshotCb = cb;
        }),
        onGameAction: vi.fn((cb: (msg: GameActionMessage<TestAction>) => void) => {
            actionCb = cb;
        }),
        onConnectionChange: vi.fn((cb: (connected: boolean) => void) => {
            connectionCb = cb;
            cb(room.connected);
        }),
        emitSnapshot: (msg: GameSnapshotMessage<TestState>) => snapshotCb?.(msg),
        emitAction: (msg: GameActionMessage<TestAction>) => actionCb?.(msg),
        emitConnection: (connected: boolean) => {
            room.connected = connected;
            connectionCb?.(connected);
        }
    };
    return room;
}

function createFakeSync(initial?: TestState): TickRoomMatchSyncPort<TestState, TestAction> & {
    setApplyResult: (result: ActionSyncApplyResult) => void;
    state: TestState | null;
} {
    let applyResult: ActionSyncApplyResult = 'ok';
    const sync = {
        state: (initial ?? null) as TestState | null,
        setApplyResult: (result: ActionSyncApplyResult) => {
            applyResult = result;
        },
        applySnapshot: vi.fn((gameState: TestState) => {
            sync.state = gameState;
        }),
        applyAction: vi.fn(() => applyResult),
        advanceSeq: vi.fn(() => 'ok' as ActionSyncApplyResult),
        applyLocalAction: vi.fn((action: TestAction) => {
            if (!sync.state) return;
            if (action.type === 'tickFrame') {
                sync.state = {
                    ...sync.state,
                    tick: (sync.state.tick ?? 0) + 1
                };
                return;
            }
            if (action.type === 'bump') {
                sync.state = {
                    ...sync.state,
                    actionSeq: sync.state.actionSeq + 1,
                    score: (sync.state.score ?? 0) + (action.scoreDelta ?? 1)
                };
            }
        }),
        getSnapshot: vi.fn(() => ({ state: sync.state }))
    };
    return sync;
}

function clientDriveConfig(overrides?: { defaultChecksumIntervalTicks?: number; maxCatchUpTicks?: number }) {
    return {
        getSimTick: (s: TestState) => s.tick ?? 0,
        createTickAction: (): TestAction => ({ type: 'tickFrame' }),
        defaultTickMs: 50,
        hashState: (s: TestState) => `h-${s.tick ?? 0}-${s.score ?? 0}`,
        defaultChecksumIntervalTicks: overrides?.defaultChecksumIntervalTicks ?? 40,
        maxCatchUpTicks: overrides?.maxCatchUpTicks
    };
}

describe('createTickRoomMatchSession', () => {
    const offlineMessage = 'offline';
    const gapLostMessage = 'gap lost';

    async function startClientDriveSession(opts?: {
        tick?: number;
        matchStartAt?: number;
        now?: number;
        maxCatchUpTicks?: number;
    }) {
        const room = createFakeRoom();
        const sync = createFakeSync({
            phase: 'playing',
            actionSeq: 0,
            tick: opts?.tick ?? 0,
            score: 0
        });
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn(),
            clientDrive: clientDriveConfig({ maxCatchUpTicks: opts?.maxCatchUpTicks })
        });
        await session.start('game-1', 0);
        const matchStartAt = opts?.matchStartAt ?? 1_000_000;
        if (opts?.now != null) {
            vi.setSystemTime(opts.now);
        }
        room.emitSnapshot({
            type: 'gameSnapshot',
            gameId: 'game-1',
            gameState: {
                phase: 'playing',
                actionSeq: 0,
                tick: opts?.tick ?? 0,
                score: 0
            },
            seq: 0,
            tickDrive: 'client',
            tickMs: 50,
            matchStartAt,
            timestamp: 0
        });
        return { room, sync, session, matchStartAt };
    }

    it('connects, starts ping, and reports connection', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const onConnected = vi.fn();
        const onRoomError = vi.fn();
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected,
            onRoomError
        });

        await session.start('game-1', 0);

        expect(room.connect).toHaveBeenCalledWith('game-1', 0);
        expect(room.startPingInterval).toHaveBeenCalledOnce();
        expect(onConnected).toHaveBeenCalledWith(true);
        expect(onRoomError).toHaveBeenCalledWith(null);
    });

    it('does not surface a terminal offlineMessage when connect leaves the room disconnected', async () => {
        const room = createFakeRoom();
        room.connect = vi.fn(async () => {
            room.connected = false;
        });
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const onRoomError = vi.fn();
        const onConnected = vi.fn();
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected,
            onRoomError
        });

        await session.start('game-1', null);

        // Auto-reconnect owns recovery; a terminal Connection Failed overlay would hide
        // Tap to reconnect while handshakes are still retrying.
        expect(onRoomError).not.toHaveBeenCalled();
        expect(room.startPingInterval).toHaveBeenCalledOnce();
    });

    it('treats connect throw as non-terminal and keeps ping/reconnect alive', async () => {
        const room = createFakeRoom();
        room.connect = vi.fn(async () => {
            throw new Error('boom');
        });
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const onRoomError = vi.fn();
        const onConnected = vi.fn();
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected,
            onRoomError
        });

        await session.start('game-1', 0);

        expect(onRoomError).not.toHaveBeenCalled();
        expect(onConnected).toHaveBeenCalledWith(false);
        expect(room.startPingInterval).toHaveBeenCalledOnce();
    });

    it('requests one room snapshot on seq gap and never retries while in flight', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        sync.setApplyResult('gap');
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        room.emitAction({ type: 'gameAction', seq: 5, action: { type: 'tickFrame' }, timestamp: 0 });
        room.emitAction({ type: 'gameAction', seq: 6, action: { type: 'tickFrame' }, timestamp: 0 });
        room.emitAction({ type: 'gameAction', seq: 7, action: { type: 'tickFrame' }, timestamp: 0 });

        expect(room.requestSnapshot).toHaveBeenCalledOnce();
    });

    it('retries snapshot request if the host never answers', async () => {
        vi.useFakeTimers();
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        sync.setApplyResult('gap');
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        room.emitAction({ type: 'gameAction', seq: 5, action: { type: 'tickFrame' }, timestamp: 0 });
        expect(room.requestSnapshot).toHaveBeenCalledOnce();

        await vi.advanceTimersByTimeAsync(750);
        expect(room.requestSnapshot).toHaveBeenCalledTimes(2);

        session.destroy();
        vi.useRealTimers();
    });

    it('clears in-flight recovery on snapshot and allows another request', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        sync.setApplyResult('gap');
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        room.emitAction({ type: 'gameAction', seq: 5, action: { type: 'tickFrame' }, timestamp: 0 });
        room.emitSnapshot({
            type: 'gameSnapshot',
            gameState: { phase: 'playing', actionSeq: 5 },
            seq: 5,
            timestamp: 0
        });
        room.emitAction({ type: 'gameAction', seq: 9, action: { type: 'tickFrame' }, timestamp: 0 });

        expect(room.requestSnapshot).toHaveBeenCalledTimes(2);
        expect(sync.applySnapshot).toHaveBeenCalledOnce();
    });

    it('ignores duplicate actions without requesting a snapshot', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 1 });
        sync.setApplyResult('duplicate');
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        room.emitAction({ type: 'gameAction', seq: 1, action: { type: 'tickFrame' }, timestamp: 0 });

        expect(room.requestSnapshot).not.toHaveBeenCalled();
    });

    it('does not request a snapshot after the match is finished', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'finished', actionSeq: 0 });
        sync.setApplyResult('gap');
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        room.emitAction({ type: 'gameAction', seq: 99, action: { type: 'tickFrame' }, timestamp: 0 });

        expect(room.requestSnapshot).not.toHaveBeenCalled();
    });

    it('defers offline gaps to a snapshot resync after reconnect instead of a terminal error', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        sync.setApplyResult('gap');
        const onRoomError = vi.fn();
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError
        });
        await session.start('game-1', 0);
        expect(room.requestSnapshot).not.toHaveBeenCalled();
        room.emitConnection(false);
        onRoomError.mockClear();

        room.emitAction({ type: 'gameAction', seq: 5, action: { type: 'tickFrame' }, timestamp: 0 });

        expect(room.requestSnapshot).not.toHaveBeenCalled();
        expect(onRoomError).not.toHaveBeenCalled();

        room.emitConnection(true);

        expect(onRoomError).toHaveBeenCalledWith(null);
        expect(room.requestSnapshot).toHaveBeenCalledOnce();
    });

    it('requests a host snapshot whenever the room reconnects during play', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);
        expect(room.requestSnapshot).not.toHaveBeenCalled();

        room.emitConnection(false);
        room.emitConnection(true);

        expect(room.requestSnapshot).toHaveBeenCalledOnce();
    });

    it('submit forwards to the room and destroy disconnects', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        session.submit({ type: 'tickFrame' });
        session.destroy();

        expect(room.submitAction).toHaveBeenCalledWith({ type: 'tickFrame' });
        expect(room.disconnect).toHaveBeenCalledOnce();
    });

    it('rejects a second start', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        await expect(session.start('game-1', 0)).rejects.toThrow(/start called twice/);
    });

    it('does not reportFinished on server-drive when an action finishes the match', async () => {
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        sync.applyAction = vi.fn(() => {
            sync.state = { phase: 'finished', actionSeq: 1 };
            return 'ok';
        });
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn()
        });
        await session.start('game-1', 0);

        room.emitAction({
            type: 'gameAction',
            seq: 1,
            action: { type: 'tickFrame' },
            timestamp: 0
        });

        expect(room.reportFinished).not.toHaveBeenCalled();
        session.destroy();
    });

    it('calls reportFinished on client-drive when an action finishes the match', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(1_000_000);
        const { room, sync, session } = await startClientDriveSession({
            tick: 0,
            matchStartAt: 1_000_000,
            now: 1_000_000
        });
        vi.mocked(sync.applyLocalAction).mockImplementation(() => {
            sync.state = { phase: 'finished', actionSeq: 1, tick: 0, score: 0 };
        });
        vi.mocked(room.reportFinished!).mockClear();

        room.emitAction({
            type: 'gameAction',
            gameId: 'game-1',
            seq: 1,
            action: { type: 'bump', atTick: 0 },
            timestamp: 0
        });

        expect(room.reportFinished).toHaveBeenCalledOnce();
        expect(room.reportFinished).toHaveBeenCalledWith(
            expect.objectContaining({ phase: 'finished' }),
            expect.any(String)
        );
        session.destroy();
        vi.useRealTimers();
    });

    it('sends periodic checksums in client-drive mode', async () => {
        vi.useFakeTimers();
        const room = createFakeRoom();
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0, tick: 0 });
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError: vi.fn(),
            clientDrive: clientDriveConfig({ defaultChecksumIntervalTicks: 3 })
        });
        await session.start('game-1', 0);
        room.emitSnapshot({
            type: 'gameSnapshot',
            gameId: 'game-1',
            gameState: { phase: 'playing', actionSeq: 0, tick: 0 },
            seq: 0,
            tickDrive: 'client',
            tickMs: 50,
            checksumIntervalTicks: 3,
            matchStartAt: Date.now(),
            timestamp: 0
        });

        vi.advanceTimersByTime(50 * 3);
        expect(room.reportChecksum).toHaveBeenCalled();
        session.destroy();
        vi.useRealTimers();
    });

    describe('client-drive atTick buffering and sync', () => {
        it('applies immediately when atTick equals simTick', async () => {
            vi.useFakeTimers();
            vi.setSystemTime(1_000_000);
            const { room, sync, session } = await startClientDriveSession({
                tick: 3,
                matchStartAt: 1_000_000,
                now: 1_000_000 + 3 * 50
            });
            vi.mocked(sync.applyLocalAction).mockClear();

            room.emitAction({
                type: 'gameAction',
                gameId: 'game-1',
                seq: 1,
                action: { type: 'bump', atTick: 3 },
                timestamp: 0
            });

            expect(sync.advanceSeq).toHaveBeenCalledWith(1);
            expect(sync.applyLocalAction).toHaveBeenCalledWith({ type: 'bump', atTick: 3 });
            expect(room.requestSnapshot).not.toHaveBeenCalled();
            expect(sync.state?.score).toBe(1);
            session.destroy();
            vi.useRealTimers();
        });

        it('buffers future atTick actions and applies them before tickFrame', async () => {
            vi.useFakeTimers();
            // Start aligned at wall tick 0; advanceTimersByTime also advances Date.now().
            const { room, sync, session } = await startClientDriveSession({
                tick: 0,
                matchStartAt: 1_000_000,
                now: 1_000_000
            });
            vi.mocked(sync.applyLocalAction).mockClear();

            room.emitAction({
                type: 'gameAction',
                gameId: 'game-1',
                seq: 1,
                action: { type: 'bump', atTick: 3 },
                timestamp: 0
            });

            expect(sync.applyLocalAction).not.toHaveBeenCalled();
            expect(sync.state?.score ?? 0).toBe(0);

            vi.advanceTimersByTime(50);
            expect(sync.state?.tick).toBe(1);
            expect(sync.state?.score ?? 0).toBe(0);

            vi.advanceTimersByTime(50);
            expect(sync.state?.tick).toBe(2);
            expect(sync.state?.score ?? 0).toBe(0);

            vi.advanceTimersByTime(50);
            // Catch-up to wall tick 3 applies the buffered bump at simTick 3.
            expect(sync.state?.score).toBe(1);
            expect(sync.state?.tick).toBe(3);
            expect(sync.applyLocalAction).toHaveBeenCalledWith({ type: 'bump', atTick: 3 });

            session.destroy();
            vi.useRealTimers();
        });

        it('requests host snapshot instead of late-applying when atTick is past simTick', async () => {
            vi.useFakeTimers();
            const { room, sync, session } = await startClientDriveSession({
                tick: 5,
                matchStartAt: 1_000_000,
                now: 1_000_000 + 5 * 50
            });
            vi.mocked(sync.applyLocalAction).mockClear();

            room.emitAction({
                type: 'gameAction',
                gameId: 'game-1',
                seq: 1,
                action: { type: 'bump', atTick: 2 },
                timestamp: 0
            });

            expect(sync.advanceSeq).toHaveBeenCalledWith(1);
            expect(sync.applyLocalAction).not.toHaveBeenCalled();
            expect(room.requestSnapshot).toHaveBeenCalledOnce();
            expect(sync.state?.score ?? 0).toBe(0);

            // Single-flight: another late action does not re-request while in flight.
            room.emitAction({
                type: 'gameAction',
                gameId: 'game-1',
                seq: 2,
                action: { type: 'bump', atTick: 1 },
                timestamp: 0
            });
            expect(room.requestSnapshot).toHaveBeenCalledOnce();

            session.destroy();
            vi.useRealTimers();
        });

        it('bursts catch-up ticks when matchStartAt wall clock is ahead of simTick', async () => {
            vi.useFakeTimers();
            const matchStartAt = 1_000_000;
            // Snapshot at tick 0 while wall clock is already at tick 10.
            const { sync, session } = await startClientDriveSession({
                tick: 0,
                matchStartAt,
                now: matchStartAt + 10 * 50,
                maxCatchUpTicks: 100
            });

            expect(sync.state?.tick).toBe(10);
            session.destroy();
            vi.useRealTimers();
        });

        it('catch-up applies buffered actions at their atTick while bursting', async () => {
            vi.useFakeTimers();
            const matchStartAt = 1_000_000;
            // Start aligned, then receive a future action and jump wall clock ahead.
            const { room, sync, session } = await startClientDriveSession({
                tick: 0,
                matchStartAt,
                now: matchStartAt,
                maxCatchUpTicks: 100
            });
            expect(sync.state?.tick).toBe(0);

            vi.setSystemTime(matchStartAt + 4 * 50);
            room.emitAction({
                type: 'gameAction',
                gameId: 'game-1',
                seq: 1,
                action: { type: 'bump', atTick: 2 },
                timestamp: 0
            });

            // Catch-up to wall tick 4 should apply bump when sim was at 2, then continue.
            expect(sync.state?.tick).toBe(4);
            expect(sync.state?.score).toBe(1);

            session.destroy();
            vi.useRealTimers();
        });
    });
});
