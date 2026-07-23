import { describe, expect, it, vi } from 'vitest';
import { createTickRoomHost } from './createTickRoomHost';
import { createFakeDoStorage } from './fakeDoStorage';
import type { TickRoomAdapter, TickRoomNotifyPort, TickRoomRecord } from './types';
import { TICK_ROOM_STORAGE_KEY } from './types';

interface TestState {
    actionSeq: number;
    phase: string;
    alive: boolean;
    score: number;
}

type TestAction =
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number }
    | { type: 'bump'; slotIndex: number };

type TestRecord = TickRoomRecord<TestState>;

function makeRecord(overrides?: Partial<TestRecord> & { gameState?: Partial<TestState> }): TestRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        lastUpdateAt: 1000,
        gameState: {
            actionSeq: 0,
            phase: 'playing',
            alive: true,
            score: 0,
            ...overrides?.gameState
        },
        ...overrides
    };
}

function createFakeWebSocketPair(): {
    client: WebSocket;
    server: WebSocket;
    sendToServer: (data: unknown) => Promise<void>;
    serverMessages: unknown[];
} {
    type MessageHandler = (event: { data: string }) => void | Promise<void>;
    let onMessage: MessageHandler | null = null;
    const serverMessages: unknown[] = [];

    const server = {
        accept() {},
        addEventListener(type: string, handler: MessageHandler) {
            if (type === 'message') onMessage = handler;
        },
        send(payload: string) {
            serverMessages.push(JSON.parse(payload));
        }
    };

    const client = {
        send() {}
    };

    return {
        client: client as unknown as WebSocket,
        server: server as unknown as WebSocket,
        serverMessages,
        async sendToServer(data: unknown) {
            await onMessage?.({ data: JSON.stringify(data) });
        }
    };
}

describe('createTickRoomHost', () => {
    function setup(opts?: { quiescent?: boolean; withWebSocket?: boolean }) {
        const doStorage = createFakeDoStorage();
        const kvPuts: string[] = [];
        const notifier: TickRoomNotifyPort<TestState, TestAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const wsPair = opts?.withWebSocket ? createFakeWebSocketPair() : null;

        let clock = 10_000;
        const adapter: TickRoomAdapter<{ unused: true }, TestRecord, TestState, TestAction> = {
            roomName: 'TestRoom',
            tickMs: 50,
            reduce(state, action) {
                state.actionSeq += 1;
                if (action.type === 'bump') state.score += 1;
                if (action.type === 'resign') {
                    state.alive = false;
                    state.phase = 'finished';
                }
                if (action.type === 'tickFrame') state.score += 10;
            },
            isQuiescent: () => opts?.quiescent ?? false,
            createTickAction: () => ({ type: 'tickFrame' }),
            parseClientAction(raw) {
                if (!raw || typeof raw !== 'object') return null;
                const a = raw as { type?: string; slotIndex?: number };
                if (a.type === 'bump' && typeof a.slotIndex === 'number') {
                    return { type: 'bump', slotIndex: a.slotIndex };
                }
                return null;
            },
            validateResign(record, slotIndex) {
                if (!record.gameState || record.gameState.phase !== 'playing') {
                    return { ok: false, status: 400, error: 'Game not active' };
                }
                if (!record.gameState.alive) {
                    return { ok: false, status: 400, error: 'Already destroyed' };
                }
                if (slotIndex !== 0) {
                    return { ok: false, status: 400, error: 'Player not found' };
                }
                return { ok: true, action: { type: 'resign', slotIndex } };
            },
            getKvNamespace: () => ({
                put: async (key, value) => {
                    kvPuts.push(key);
                    void value;
                }
            }),
            kvKeyPrefix: 'test_game:',
            getNotifyWorkerUrl: () => 'http://worker'
        };

        const host = createTickRoomHost(
            {
                gameId: 'g1',
                doStorage,
                kv: {
                    put: async (key, value) => {
                        kvPuts.push(key);
                        void value;
                    }
                },
                notifier,
                now: () => clock,
                createWebSocketPair: wsPair
                    ? () => ({ client: wsPair.client, server: wsPair.server })
                    : undefined
            },
            adapter,
            { unused: true }
        );

        return {
            host,
            doStorage,
            notifier,
            kvPuts,
            wsPair,
            advance: (ms: number) => (clock += ms)
        };
    }

    it('starts room, runs tickFrame on alarm, skips shared-worker notify for ticks', async () => {
        const { host, doStorage, notifier, advance } = setup();
        const record = makeRecord();

        const startRes = await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: record })
            })
        );
        expect(startRes.status).toBe(200);
        expect(doStorage.getAlarmAt()).not.toBeNull();

        // Advance past default doStorageThrottleMs (250) so the tick persists to DO storage.
        advance(250);
        await host.alarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.actionSeq).toBe(1);
        expect(stored?.gameState?.score).toBe(10);
        expect(notifier.gameAction).not.toHaveBeenCalled();
    });

    it('throttles DO storage puts across rapid ticks but always puts on client actions', async () => {
        const { host, doStorage, advance, wsPair } = setup({ withWebSocket: true });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const putsAfterStart = doStorage.putCount;

        // Five ticks at 50ms — only one DO put expected within the 250ms throttle window after start.
        for (let i = 0; i < 5; i++) {
            advance(50);
            await host.alarm();
        }
        expect(doStorage.putCount - putsAfterStart).toBe(1);

        // Node Response rejects status 101; pair listeners are still wired before the throw.
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);

        const putsBeforeAction = doStorage.putCount;
        await wsPair!.sendToServer({
            type: 'submitAction',
            action: { type: 'bump', slotIndex: 0 }
        });
        expect(doStorage.putCount - putsBeforeAction).toBe(1);

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.score).toBe(51); // 5 ticks × 10 + 1 bump
    });

    it('validateResign finishes the game and calls gameEnded', async () => {
        const { host, doStorage, notifier } = setup();
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );

        const resignRes = await host.fetch(
            new Request('https://room/resign', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 0 })
            })
        );
        expect(resignRes.status).toBe(200);
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
        expect(notifier.gameEnded).toHaveBeenCalledOnce();
        expect(notifier.gameSnapshot).toHaveBeenCalled();
    });

    it('does not schedule alarm when quiescent', async () => {
        const { host, doStorage } = setup({ quiescent: true });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        // Start always sets first alarm
        expect(doStorage.getAlarmAt()).not.toBeNull();
        await doStorage.deleteAlarm();

        await host.alarm();
        // Still quiescent after tick skip — no reschedule
        expect(doStorage.getAlarmAt()).toBeNull();
    });

    it('requestSnapshot sends gameSnapshot to the requesting session', async () => {
        const { host, wsPair } = setup({ withWebSocket: true });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord({ gameState: { score: 42, actionSeq: 3 } }) })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);

        await wsPair!.sendToServer({ type: 'requestSnapshot' });

        const snapshot = wsPair!.serverMessages.find(
            (m): m is { type: string; gameState: TestState; seq: number } =>
                typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
        );
        expect(snapshot).toBeDefined();
        expect(snapshot!.gameState.score).toBe(42);
        expect(snapshot!.seq).toBe(3);
    });

    it('requestSnapshot errors when room has no game state', async () => {
        const { host, wsPair } = setup({ withWebSocket: true });
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);

        await wsPair!.sendToServer({ type: 'requestSnapshot' });

        expect(wsPair!.serverMessages).toContainEqual({ type: 'error', error: 'No game state' });
    });
});
