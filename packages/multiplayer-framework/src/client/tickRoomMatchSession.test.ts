import { describe, expect, it, vi } from 'vitest';
import {
    createTickRoomMatchSession,
    type TickRoomMatchRoomPort,
    type TickRoomMatchSyncPort
} from './tickRoomMatchSession';
import type { ActionSyncApplyResult } from '../shared/sync';
import type { GameActionMessage, GameSnapshotMessage } from '../shared/sync';

type TestState = { phase: string; actionSeq: number; tick?: number };
type TestAction = { type: 'tickFrame' };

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
            if (sync.state && action.type === 'tickFrame') {
                sync.state = {
                    ...sync.state,
                    actionSeq: sync.state.actionSeq,
                    tick: ((sync.state as TestState & { tick?: number }).tick ?? 0) + 1
                };
            }
        }),
        getSnapshot: vi.fn(() => ({ state: sync.state }))
    };
    return sync;
}

describe('createTickRoomMatchSession', () => {
    const offlineMessage = 'offline';
    const gapLostMessage = 'gap lost';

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

    it('surfaces offlineMessage when connect leaves the room disconnected', async () => {
        const room = createFakeRoom();
        room.connect = vi.fn(async () => {
            room.connected = false;
        });
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
        const onRoomError = vi.fn();
        const session = createTickRoomMatchSession({
            room,
            sync,
            offlineMessage,
            gapLostMessage,
            onConnected: vi.fn(),
            onRoomError
        });

        await session.start('game-1', null);

        expect(onRoomError).toHaveBeenCalledWith(offlineMessage);
    });

    it('surfaces connect failures', async () => {
        const room = createFakeRoom();
        room.connect = vi.fn(async () => {
            throw new Error('boom');
        });
        const sync = createFakeSync({ phase: 'playing', actionSeq: 0 });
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

        expect(onRoomError).toHaveBeenCalledWith('Room WebSocket connect failed: boom');
        expect(onRoomError).toHaveBeenCalledWith(offlineMessage);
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

    it('surfaces gapLostMessage when a gap occurs while disconnected', async () => {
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
        room.emitConnection(false);
        onRoomError.mockClear();

        room.emitAction({ type: 'gameAction', seq: 5, action: { type: 'tickFrame' }, timestamp: 0 });

        expect(room.requestSnapshot).not.toHaveBeenCalled();
        expect(onRoomError).toHaveBeenCalledWith(gapLostMessage);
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
            clientDrive: {
                getSimTick: s => s.tick ?? 0,
                createTickAction: () => ({ type: 'tickFrame' }),
                defaultTickMs: 50,
                hashState: s => `h-${s.tick ?? 0}`,
                defaultChecksumIntervalTicks: 3
            }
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
            timestamp: 0
        });

        vi.advanceTimersByTime(50 * 3);
        expect(room.reportChecksum).toHaveBeenCalled();
        session.destroy();
        vi.useRealTimers();
    });
});
