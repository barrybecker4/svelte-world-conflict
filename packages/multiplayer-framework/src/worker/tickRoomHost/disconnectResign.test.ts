import { describe, expect, it, vi } from 'vitest';
import { createTickRoomHost } from './createTickRoomHost';
import { createFakeDoStorage } from './fakeDoStorage';
import type { TickRoomAdapter, TickRoomNotifyPort, TickRoomRecord } from './types';
import { TICK_ROOM_STORAGE_KEY } from './types';

interface TestState {
    actionSeq: number;
    phase: string;
    aliveBySlot: Record<number, boolean>;
}

type TestAction = { type: 'tickFrame' } | { type: 'resign'; slotIndex: number } | { type: 'idleTimeout' };

type TestRecord = TickRoomRecord<TestState>;

function makeRecord(): TestRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        lastUpdateAt: 1000,
        gameState: {
            actionSeq: 0,
            phase: 'playing',
            aliveBySlot: { 0: true, 1: true }
        }
    };
}

function createFakeWebSocketPair(): {
    client: WebSocket;
    server: WebSocket;
    sendToServer: (data: unknown) => Promise<void>;
    closeServer: () => void;
    serverMessages: unknown[];
} {
    type MessageHandler = (event: { data: string }) => void | Promise<void>;
    type CloseHandler = () => void;
    let onMessage: MessageHandler | null = null;
    let onClose: CloseHandler | null = null;
    const serverMessages: unknown[] = [];

    const server = {
        accept() {},
        addEventListener(type: string, handler: MessageHandler | CloseHandler) {
            if (type === 'message') onMessage = handler as MessageHandler;
            if (type === 'close') onClose = handler as CloseHandler;
        },
        send(payload: string) {
            serverMessages.push(JSON.parse(payload));
        }
    };

    return {
        client: { send() {} } as unknown as WebSocket,
        server: server as unknown as WebSocket,
        serverMessages,
        async sendToServer(data: unknown) {
            await onMessage?.({ data: JSON.stringify(data) });
        },
        closeServer() {
            onClose?.();
        }
    };
}

describe('tick room disconnect resign grace', () => {
    function setup(opts: {
        resignOnDisconnect?: boolean;
        graceMs?: number;
        idlePresenceMs?: number;
        absentHumanPolicy?: 'finishMatch' | 'resignAbsent';
    }) {
        const doStorage = createFakeDoStorage();
        const pairs: ReturnType<typeof createFakeWebSocketPair>[] = [];
        let clock = 10_000;

        const adapter: TickRoomAdapter<{ unused: true }, TestRecord, TestState, TestAction> = {
            roomName: 'DisconnectTestRoom',
            tickMs: 50,
            resignOnDisconnect: opts.resignOnDisconnect ?? true,
            disconnectResignGraceMs: opts.graceMs,
            reduce(state, action) {
                state.actionSeq += 1;
                if (action.type === 'resign') {
                    state.aliveBySlot[action.slotIndex] = false;
                }
                if (action.type === 'idleTimeout') {
                    state.phase = 'finished';
                }
            },
            isQuiescent: () => false,
            createTickAction: () => ({ type: 'tickFrame' }),
            parseClientAction: () => null,
            validateResign(record, slotIndex) {
                if (!record.gameState || record.gameState.phase !== 'playing') {
                    return { ok: false, status: 400, error: 'Game not active' };
                }
                if (!record.gameState.aliveBySlot[slotIndex]) {
                    return { ok: false, status: 400, error: 'Already resigned' };
                }
                return { ok: true, action: { type: 'resign', slotIndex } };
            },
            getKvNamespace: () => ({ put: async () => {} }),
            kvKeyPrefix: 'test_game:',
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout:
                opts.idlePresenceMs !== undefined
                    ? {
                          presenceMs: opts.idlePresenceMs,
                          absentHumanPolicy: opts.absentHumanPolicy,
                          getPlayerSlots: () => [0, 1],
                          isPresenceHuman: (state, slot) => !!state.aliveBySlot[slot],
                          isActionableHuman: () => false,
                          createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
                      }
                    : undefined
        };

        const notifier: TickRoomNotifyPort<TestState, TestAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };

        const host = createTickRoomHost(
            {
                gameId: 'g1',
                doStorage,
                kv: { put: async () => {} },
                notifier,
                now: () => clock,
                createWebSocketPair: () => {
                    const pair = createFakeWebSocketPair();
                    pairs.push(pair);
                    return { client: pair.client, server: pair.server };
                }
            },
            adapter,
            { unused: true }
        );

        async function openSession(slotIndex: number) {
            await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
            const pair = pairs[pairs.length - 1]!;
            await pair.sendToServer({ type: 'subscribe', slotIndex });
            return pair;
        }

        async function fireAlarm() {
            await doStorage.deleteAlarm();
            await host.alarm();
        }

        return {
            host,
            doStorage,
            notifier,
            pairs,
            openSession,
            fireAlarm,
            advance: (ms: number) => {
                clock += ms;
            }
        };
    }

    it('does not resign immediately when grace is set; broadcasts reconnecting', async () => {
        const { host, doStorage, openSession, fireAlarm, advance } = setup({ graceMs: 45_000 });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const peer = await openSession(1);
        const leaving = await openSession(0);
        peer.serverMessages.length = 0;

        leaving.closeServer();

        expect(peer.serverMessages).toContainEqual({
            type: 'playerConnection',
            gameId: 'g1',
            slotIndex: 0,
            status: 'reconnecting'
        });

        advance(10_000);
        await fireAlarm();

        const mid = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(mid?.gameState?.aliveBySlot[0]).toBe(true);
        expect(mid?.gameState?.phase).toBe('playing');
    });

    it('resigns after the grace period if the seat never resubscribes', async () => {
        const { host, doStorage, notifier, openSession, fireAlarm, advance } = setup({ graceMs: 45_000 });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await openSession(1);
        const leaving = await openSession(0);
        leaving.closeServer();

        advance(45_000);
        await fireAlarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.aliveBySlot[0]).toBe(false);
        expect(notifier.gameAction).toHaveBeenCalled();
    });

    it('cancels resign when the same slot resubscribes within the grace period', async () => {
        const { host, doStorage, openSession, fireAlarm, advance } = setup({ graceMs: 45_000 });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const peer = await openSession(1);
        const leaving = await openSession(0);
        leaving.closeServer();

        advance(5_000);
        peer.serverMessages.length = 0;
        const returning = await openSession(0);

        expect(peer.serverMessages).toContainEqual({
            type: 'playerConnection',
            gameId: 'g1',
            slotIndex: 0,
            status: 'connected'
        });
        expect(returning.serverMessages.some(m => (m as { type?: string }).type === 'subscribed')).toBe(true);

        advance(50_000);
        await fireAlarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.aliveBySlot[0]).toBe(true);
    });

    it('does not resign when a second session still holds the same slot', async () => {
        const { host, doStorage, openSession, fireAlarm, advance } = setup({ graceMs: 0 });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const first = await openSession(0);
        await openSession(0); // second tab / takeover
        first.closeServer();

        advance(1_000);
        await fireAlarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.aliveBySlot[0]).toBe(true);
    });

    it('still resigns immediately when grace is 0 and no other session holds the slot', async () => {
        const { host, doStorage, openSession } = setup({ graceMs: 0 });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await openSession(1);
        const leaving = await openSession(0);
        leaving.closeServer();

        await vi.waitFor(async () => {
            const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
            expect(stored?.gameState?.aliveBySlot[0]).toBe(false);
        });
    });

    it('keeps a reconnecting seat out of idle presence expiry during grace', async () => {
        const { host, doStorage, openSession, fireAlarm, advance } = setup({
            graceMs: 45_000,
            idlePresenceMs: 10_000
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        // Only slot 0 was ever present; after disconnect both tracked seats would
        // otherwise look abandoned within idlePresenceMs.
        const leaving = await openSession(0);
        leaving.closeServer();

        advance(15_000);
        await fireAlarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.aliveBySlot[0]).toBe(true);
    });

    it('does not per-seat idle-resign a seat that is still in disconnect grace', async () => {
        const { host, doStorage, openSession, fireAlarm, advance, notifier } = setup({
            graceMs: 45_000,
            idlePresenceMs: 10_000,
            absentHumanPolicy: 'resignAbsent'
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const peer = await openSession(1);
        const leaving = await openSession(0);
        leaving.closeServer();

        // Past presenceMs but still inside disconnect grace — resignAbsent must wait.
        // Refresh peer presence so only the disconnected seat looks stale.
        advance(15_000);
        await peer.sendToServer({ type: 'ping', timestamp: 1 });
        await fireAlarm();

        const mid = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(mid?.gameState?.aliveBySlot[0]).toBe(true);
        expect(mid?.gameState?.aliveBySlot[1]).toBe(true);

        // After grace expires, disconnect resign (not idle) removes the seat.
        advance(40_000);
        await peer.sendToServer({ type: 'ping', timestamp: 1 });
        await fireAlarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.aliveBySlot[0]).toBe(false);
        expect(notifier.gameAction).toHaveBeenCalled();
    });
});
