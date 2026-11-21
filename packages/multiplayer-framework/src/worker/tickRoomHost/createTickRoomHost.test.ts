import { describe, expect, it, vi } from 'vitest';
import { createTickRoomHost } from './createTickRoomHost';
import { createFakeDoStorage } from './fakeDoStorage';
import type { TickRoomAdapter, TickRoomNotifyPort, TickRoomRecord, TickRoomSharedStorePort } from './types';
import { createTickRoomSharedStorePortFromWorkerUrl } from './createTickRoomHost';
import { TICK_ROOM_STORAGE_KEY } from './types';

interface TestState {
    actionSeq: number;
    phase: string;
    alive: boolean;
    score: number;
    humanSlots?: number[];
    endReason?: 'idle_timeout';
}

type TestAction =
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number }
    | { type: 'bump'; slotIndex: number }
    | { type: 'idleTimeout' };

type TestRecord = TickRoomRecord<TestState>;

function makeRecord(overrides?: Partial<TestRecord> & { gameState?: Partial<TestState> }): TestRecord {
    const { gameState: gameStateOverrides, ...rest } = overrides ?? {};
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        lastUpdateAt: 1000,
        ...rest,
        gameState: {
            actionSeq: 0,
            phase: 'playing',
            alive: true,
            score: 0,
            ...gameStateOverrides
        }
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
    function setup(opts?: {
        quiescent?: boolean;
        /** When set, overrides static `quiescent` for wake-on-input tests. */
        isQuiescentFn?: (state: TestState) => boolean;
        withWebSocket?: boolean;
        idlePresenceMs?: number;
        idleActionMs?: number;
        actionIdlePhases?: string[];
        tickSync?: 'action' | 'snapshot';
        relayClientActions?: boolean;
        doStorageThrottleMs?: number;
        projectTickSnapshot?: (state: TestState) => TestState;
        durableCheckpointKey?: (state: TestState) => string | number;
        startGate?: TickRoomAdapter<{ unused: true }, TestRecord, TestState, TestAction>['startGate'];
        fixedRateTicks?: boolean;
    }) {
        const doStorage = createFakeDoStorage();
        const kvPuts: string[] = [];
        const notifier: TickRoomNotifyPort<TestState, TestAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const sharedStore: TickRoomSharedStorePort<TestRecord> = {
            save: vi.fn(async () => {})
        };
        const wsPair = opts?.withWebSocket ? createFakeWebSocketPair() : null;

        let clock = 10_000;
        const adapter: TickRoomAdapter<{ unused: true }, TestRecord, TestState, TestAction> = {
            roomName: 'TestRoom',
            tickMs: 50,
            tickSync: opts?.tickSync,
            relayClientActions: opts?.relayClientActions,
            doStorageThrottleMs: opts?.doStorageThrottleMs,
            projectTickSnapshot: opts?.projectTickSnapshot,
            durableCheckpointKey: opts?.durableCheckpointKey,
            startGate: opts?.startGate,
            fixedRateTicks: opts?.fixedRateTicks,
            reduce(state, action) {
                state.actionSeq += 1;
                if (action.type === 'bump') state.score += 1;
                if (action.type === 'resign') {
                    state.alive = false;
                    state.phase = 'finished';
                }
                if (action.type === 'tickFrame') {
                    state.score += 10;
                    // Mirror snake/warfront: countdown elapses into playing on ticks.
                    if (state.phase === 'countdown') {
                        state.phase = 'playing';
                    } else if (state.phase === 'interstitial') {
                        state.phase = 'countdown';
                    }
                }
                if (action.type === 'idleTimeout') {
                    state.phase = 'finished';
                    state.endReason = 'idle_timeout';
                }
            },
            isQuiescent: state => opts?.isQuiescentFn?.(state) ?? opts?.quiescent ?? false,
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
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout:
                opts?.idlePresenceMs !== undefined || opts?.idleActionMs !== undefined
                    ? {
                          presenceMs: opts.idlePresenceMs,
                          actionMs: opts.idleActionMs,
                          getPlayerSlots: state => state.humanSlots ?? [0],
                          isPresenceHuman: state => state.alive,
                          isActionableHuman: state => state.alive && state.phase === 'playing',
                          isActionIdlePhase: state => (opts.actionIdlePhases ?? ['playing']).includes(state.phase),
                          createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
                      }
                    : undefined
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
                sharedStore,
                now: () => clock,
                createWebSocketPair: wsPair ? () => ({ client: wsPair.client, server: wsPair.server }) : undefined
            },
            adapter,
            { unused: true }
        );

        return {
            host,
            doStorage,
            notifier,
            sharedStore,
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

        // Advance past default doStorageThrottleMs (30000) so the tick persists to DO storage.
        advance(30_000);
        await host.alarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.actionSeq).toBe(1);
        expect(stored?.gameState?.score).toBe(10);
        expect(notifier.gameAction).not.toHaveBeenCalled();
    });

    describe('POST /rematch', () => {
        const rematchMessages = (messages: unknown[]) =>
            messages.filter(m => (m as { type?: string }).type === 'rematchCreated');

        it('broadcasts rematchCreated to connected sockets and replays it on subscribe', async () => {
            const { host, wsPair } = setup({ withWebSocket: true });
            // Node Response rejects status 101; pair listeners are still wired before the throw.
            await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);

            const res = await host.fetch(
                new Request('https://room/rematch?gameId=g1', {
                    method: 'POST',
                    body: JSON.stringify({ rematchGameId: 'g2' })
                })
            );
            expect(res.status).toBe(200);
            expect(rematchMessages(wsPair!.serverMessages)).toEqual([
                { type: 'rematchCreated', gameId: 'g1', rematchGameId: 'g2' }
            ]);

            await wsPair!.sendToServer({ type: 'subscribe', gameId: 'g1', slotIndex: 1 });
            expect(rematchMessages(wsPair!.serverMessages)).toHaveLength(2);
        });

        it('rejects a missing rematchGameId', async () => {
            const { host } = setup();
            const res = await host.fetch(
                new Request('https://room/rematch?gameId=g1', { method: 'POST', body: '{}' })
            );
            expect(res.status).toBe(400);
        });
    });

    describe('tick alarm cadence', () => {
        async function startRoom(fixedRateTicks: boolean) {
            const ctx = setup({ fixedRateTicks });
            await ctx.host.fetch(
                new Request('https://room/start', {
                    method: 'POST',
                    body: JSON.stringify({ gameRecord: makeRecord() })
                })
            );
            /** The DO runtime clears a delivered alarm before invoking alarm(). */
            const fire = async () => {
                await ctx.doStorage.deleteAlarm();
                await ctx.host.alarm();
            };
            return { ...ctx, fire };
        }

        it('default: next alarm is tickMs after the tick finished, so latency stretches it', async () => {
            const { fire, doStorage, advance } = await startRoom(false);
            expect(doStorage.getAlarmAt()).toBe(10_050);
            advance(80); // alarm delivered 30 ms late
            await fire();
            expect(doStorage.getAlarmAt()).toBe(10_130);
        });

        it('fixedRateTicks: next alarm stays on the tickMs grid despite late delivery', async () => {
            const { fire, doStorage, advance } = await startRoom(true);
            expect(doStorage.getAlarmAt()).toBe(10_050);
            advance(80);
            await fire();
            expect(doStorage.getAlarmAt()).toBe(10_100);
            advance(30); // 10_110
            await fire();
            expect(doStorage.getAlarmAt()).toBe(10_150);
        });

        it('fixedRateTicks: after a stall, fires one tick immediately and does not burst', async () => {
            const { fire, doStorage, advance } = await startRoom(true);
            advance(2_000); // 12_000, far past the 10_050 target
            await fire();
            expect(doStorage.getAlarmAt()).toBe(12_000);
            await fire();
            expect(doStorage.getAlarmAt()).toBe(12_050);
        });
    });

    it('throttles DO storage puts across rapid ticks and high-rate client actions', async () => {
        const { host, doStorage, advance, wsPair } = setup({ withWebSocket: true });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const putsAfterStart = doStorage.putCount;

        // Five ticks at 50ms — no DO put within the 30000ms throttle window after start.
        for (let i = 0; i < 5; i++) {
            advance(50);
            await host.alarm();
        }
        expect(doStorage.putCount - putsAfterStart).toBe(0);

        // Crossing the throttle window persists once.
        advance(30_000);
        await host.alarm();
        expect(doStorage.putCount - putsAfterStart).toBe(1);

        // Node Response rejects status 101; pair listeners are still wired before the throw.
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);

        const putsBeforeAction = doStorage.putCount;
        await wsPair!.sendToServer({
            type: 'submitAction',
            action: { type: 'bump', slotIndex: 0 }
        });
        // Still inside throttle window after the tick put — no extra put.
        expect(doStorage.putCount - putsBeforeAction).toBe(0);
    });

    it('persists immediately when the durable checkpoint advances inside the throttle window', async () => {
        const { host, doStorage, advance } = setup({
            durableCheckpointKey: state => Math.floor(state.score / 30)
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        const putsAfterStart = doStorage.putCount;

        // score 10, 20: checkpoint 0 -> no put. score 30: checkpoint 1 -> put.
        for (let i = 0; i < 2; i++) {
            advance(50);
            await host.alarm();
        }
        expect(doStorage.putCount - putsAfterStart).toBe(0);

        advance(50);
        await host.alarm();
        expect(doStorage.putCount - putsAfterStart).toBe(1);
        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.score).toBe(30);

        advance(50);
        await host.alarm();
        expect(doStorage.putCount - putsAfterStart).toBe(1);
    });

    describe('startGate', () => {
        const gate = {
            getRequiredSlots: () => [0, 1],
            isAtStart: (state: TestState) => state.phase === 'countdown',
            maxWaitMs: 1000
        };

        async function startCountdownRoom() {
            const ctx = setup({ withWebSocket: true, startGate: gate });
            await ctx.host.fetch(
                new Request('https://room/start', {
                    method: 'POST',
                    body: JSON.stringify({ gameRecord: makeRecord({ gameState: { phase: 'countdown' } }) })
                })
            );
            await ctx.host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
            return ctx;
        }

        async function tickAndRead(ctx: Awaited<ReturnType<typeof startCountdownRoom>>) {
            ctx.advance(50);
            await ctx.host.alarm();
            const res = await ctx.host.fetch(new Request('https://room/state'));
            const body = (await res.json()) as { gameRecord: TestRecord | null };
            return body.gameRecord!.gameState!;
        }

        it('holds the first tick until every required slot subscribes', async () => {
            const ctx = await startCountdownRoom();

            await ctx.wsPair!.sendToServer({ type: 'subscribe', gameId: 'g1', slotIndex: 0 });
            expect((await tickAndRead(ctx)).phase).toBe('countdown');
            expect(ctx.doStorage.getAlarmAt()).not.toBeNull();

            await ctx.wsPair!.sendToServer({ type: 'subscribe', gameId: 'g1', slotIndex: 1 });
            expect((await tickAndRead(ctx)).phase).toBe('playing');
        });

        it('starts anyway after maxWaitMs when a player never connects', async () => {
            const ctx = await startCountdownRoom();
            await ctx.wsPair!.sendToServer({ type: 'subscribe', gameId: 'g1', slotIndex: 0 });

            expect((await tickAndRead(ctx)).phase).toBe('countdown');
            ctx.advance(1000);
            expect((await tickAndRead(ctx)).phase).toBe('playing');
        });
    });

    it('broadcasts client actions without awaiting a slow DO storage put', async () => {
        const { host, doStorage, wsPair, advance } = setup({
            withWebSocket: true,
            doStorageThrottleMs: 0
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);

        const gate = { release: null as (() => void) | null };
        const hang = () =>
            new Promise<void>(resolve => {
                gate.release = resolve;
            });
        const originalPut = doStorage.put.bind(doStorage);
        doStorage.put = async (key, value) => {
            await hang();
            return originalPut(key, value);
        };

        const afterSubscribe = wsPair!.serverMessages.length;
        await wsPair!.sendToServer({
            type: 'submitAction',
            action: { type: 'bump', slotIndex: 0 }
        });

        const actions = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string; action?: { type: string } } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameAction'
            );
        expect(actions.some(a => a.action?.type === 'bump')).toBe(true);

        advance(50);
        await host.alarm();
        expect(
            wsPair!.serverMessages
                .slice(afterSubscribe)
                .some(
                    m =>
                        typeof m === 'object' &&
                        m !== null &&
                        (m as { type?: string }).type === 'gameAction' &&
                        (m as { action?: { type: string } }).action?.type === 'tickFrame'
                )
        ).toBe(true);

        gate.release?.();
    });

    it('does not relay client actions when relayClientActions is false', async () => {
        const { host, wsPair, advance } = setup({
            withWebSocket: true,
            tickSync: 'snapshot',
            relayClientActions: false
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        const afterSubscribe = wsPair!.serverMessages.length;

        await wsPair!.sendToServer({
            type: 'submitAction',
            action: { type: 'bump', slotIndex: 0 }
        });

        const actions = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameAction'
            );
        expect(actions).toHaveLength(0);

        advance(50);
        await host.alarm();
        const snapshots = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string; gameState: TestState } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
            );
        expect(snapshots.length).toBeGreaterThanOrEqual(1);
        // bump + tickFrame
        expect(snapshots.at(-1)!.gameState.score).toBe(11);
        expect(snapshots.at(-1)!.gameState.actionSeq).toBe(2);
    });

    it('projectTickSnapshot shapes alarm snapshots but not subscribe snapshots', async () => {
        const { host, wsPair, advance } = setup({
            withWebSocket: true,
            tickSync: 'snapshot',
            projectTickSnapshot: state => ({ ...state, score: state.score + 1000 })
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });
        const subscribeSnap = wsPair!.serverMessages.find(
            (m): m is { type: string; gameState: TestState } =>
                typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
        );
        expect(subscribeSnap?.gameState.score).toBe(0);

        const afterSubscribe = wsPair!.serverMessages.length;
        advance(50);
        await host.alarm();
        const tickSnaps = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string; gameState: TestState } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
            );
        expect(tickSnaps.at(-1)!.gameState.score).toBe(1010);
    });

    it('tickSync snapshot broadcasts gameSnapshot instead of tickFrame gameAction', async () => {
        const { host, notifier, advance, wsPair } = setup({
            withWebSocket: true,
            tickSync: 'snapshot'
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        const afterSubscribe = wsPair!.serverMessages.length;

        advance(50);
        await host.alarm();

        const tickActions = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string; action?: { type: string }; seq?: number; gameState?: TestState } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameAction'
            );
        const snapshots = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string; seq: number; gameState: TestState } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
            );

        expect(tickActions).toHaveLength(0);
        expect(snapshots.length).toBeGreaterThanOrEqual(1);
        expect(snapshots[0]!.gameState.actionSeq).toBe(1);
        expect(snapshots[0]!.gameState.score).toBe(10);
        // High-rate tick snapshots stay on the room WS (no shared-worker notify).
        expect(notifier.gameSnapshot).not.toHaveBeenCalled();
        expect(notifier.gameAction).not.toHaveBeenCalled();
    });

    it('validateResign finishes the game and calls gameEnded', async () => {
        const { host, doStorage, notifier, sharedStore } = setup();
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
        expect(sharedStore.save).toHaveBeenCalledOnce();
        const saved = (sharedStore.save as ReturnType<typeof vi.fn>).mock.calls[0]![0] as TestRecord;
        expect(saved.status).toBe('COMPLETED');
        expect(saved.gameState?.phase).toBe('finished');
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

    it('force-finishes on presence idle timeout', async () => {
        const { host, doStorage, notifier, advance, wsPair } = setup({
            withWebSocket: true,
            idlePresenceMs: 10_000
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(9_999);
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();

        advance(2);
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
        expect(notifier.gameEnded).toHaveBeenCalledOnce();
        const endedState = (notifier.gameEnded as ReturnType<typeof vi.fn>).mock.calls[0]![1] as TestState;
        expect(endedState.endReason).toBe('idle_timeout');
    });

    it('presence pings refresh idle clock', async () => {
        const { host, doStorage, advance, wsPair } = setup({
            withWebSocket: true,
            idlePresenceMs: 10_000
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });

        for (let i = 0; i < 3; i++) {
            advance(9_000);
            await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
            await host.alarm();
        }
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
    });

    it('force-finishes on action idle timeout while still present', async () => {
        const { host, doStorage, notifier, advance, wsPair } = setup({
            withWebSocket: true,
            idlePresenceMs: 60_000,
            idleActionMs: 20_000
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(19_999);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();

        advance(2);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
        expect(notifier.gameEnded).toHaveBeenCalledOnce();
    });

    it('gameplay actions refresh action idle clock', async () => {
        const { host, doStorage, advance, wsPair } = setup({
            withWebSocket: true,
            idleActionMs: 20_000
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });

        for (let i = 0; i < 3; i++) {
            advance(15_000);
            await wsPair!.sendToServer({
                type: 'submitAction',
                action: { type: 'bump', slotIndex: 0 }
            });
            await host.alarm();
        }
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
    });

    it('does not action-timeout outside action-idle phases', async () => {
        const { host, doStorage, advance, wsPair } = setup({
            withWebSocket: true,
            idleActionMs: 5_000,
            actionIdlePhases: ['playing']
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({
                    gameRecord: makeRecord({ gameState: { phase: 'countdown' } })
                })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(20_000);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        // Idle check runs before the tick that would leave countdown — still safe.
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
    });

    it('resets action idle clock when entering playing after interstitial/countdown', async () => {
        // Repro: human watches round 1 without turning; wall-clock exceeds actionMs during
        // interstitial+countdown; round 2 must not force-finish on the first playing tick.
        const { host, doStorage, advance, wsPair } = setup({
            withWebSocket: true,
            idlePresenceMs: 60_000,
            idleActionMs: 5_000,
            actionIdlePhases: ['playing']
        });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({
                    gameRecord: makeRecord({ gameState: { phase: 'interstitial' } })
                })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });

        // Age well past actionMs while not in an action-idle phase.
        advance(20_000);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm(); // interstitial → countdown
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();

        advance(50);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm(); // countdown → playing (clock must refresh here)
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();

        // Still within a fresh actionMs window after entering playing.
        advance(4_000);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();

        // After a full actionMs in playing with no gameplay actions, timeout applies.
        advance(1_500);
        await wsPair!.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
    });

    it('schedules idle-check alarm when quiescent with idle policy', async () => {
        const { host, doStorage } = setup({ quiescent: true, idlePresenceMs: 10_000 });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await doStorage.deleteAlarm();

        await host.alarm();
        expect(doStorage.getAlarmAt()).not.toBeNull();
    });

    it('pulls idle-check alarm forward when submitAction leaves quiescence', async () => {
        const tickMs = 50;
        const idleCheckMs = 1000;
        const { host, doStorage, wsPair, advance } = setup({
            withWebSocket: true,
            idlePresenceMs: 10_000,
            // score === 0 → quiescent; bump raises score and wakes the sim.
            isQuiescentFn: state => state.score === 0
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        // Drop start's tickMs alarm so the next schedule uses idle-check.
        await doStorage.deleteAlarm();
        await host.alarm();

        const idleAlarmAt = doStorage.getAlarmAt();
        expect(idleAlarmAt).toBe(10_000 + idleCheckMs);

        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair!.sendToServer({ type: 'subscribe', slotIndex: 0 });
        await wsPair!.sendToServer({
            type: 'submitAction',
            action: { type: 'bump', slotIndex: 0 }
        });

        const wakeAlarmAt = doStorage.getAlarmAt();
        expect(wakeAlarmAt).toBe(10_000 + tickMs);
        expect(wakeAlarmAt!).toBeLessThan(idleAlarmAt!);

        advance(tickMs);
        await host.alarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        // bump (+1) then tickFrame (+10)
        expect(stored?.gameState?.score).toBe(11);
    });

    it('does not presence-timeout when no humans remain alive (e.g. crash death)', async () => {
        const { host, doStorage, advance } = setup({ idlePresenceMs: 1_000 });
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({
                    gameRecord: makeRecord({
                        gameState: {
                            alive: false,
                            phase: 'playing',
                            actionSeq: 0,
                            score: 0
                        }
                    })
                })
            })
        );

        advance(5_000);
        await host.alarm();

        const still = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(still).toBeDefined();
        expect(still?.gameState?.endReason).toBeUndefined();
        expect(still?.gameState?.phase).toBe('playing');
    });
});

describe('createTickRoomHost client tickDrive', () => {
    type DriveState = TestState & { tick: number };
    type DriveAction = TestAction | { type: 'bump'; slotIndex: number; atTick?: number };

    function setupClientDrive(opts?: {
        withWebSocket?: boolean;
        hashState?: (state: DriveState) => string;
        /** When set, tickFrame marks finished at this sim tick (for reportFinished tests). */
        finishAtTick?: number;
    }) {
        const doStorage = createFakeDoStorage();
        const notifier: TickRoomNotifyPort<DriveState, DriveAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const wsPair = opts?.withWebSocket ? createFakeWebSocketPair() : null;
        let clock = 10_000;

        const adapter: TickRoomAdapter<{ unused: true }, TickRoomRecord<DriveState>, DriveState, DriveAction> = {
            roomName: 'ClientDriveRoom',
            tickMs: 50,
            tickDrive: 'client',
            cloneState: s => ({ ...s }),
            getSimTick: s => s.tick,
            hashState: opts?.hashState,
            reduce(state, action) {
                if (action.type === 'tickFrame') {
                    state.tick += 1;
                    if (opts?.finishAtTick != null && state.tick >= opts.finishAtTick) {
                        state.phase = 'finished';
                    }
                    return;
                }
                state.actionSeq += 1;
                if (action.type === 'bump') state.score += 1;
                if (action.type === 'resign') {
                    state.alive = false;
                    state.phase = 'finished';
                }
                if (action.type === 'idleTimeout') {
                    state.phase = 'finished';
                    state.endReason = 'idle_timeout';
                }
            },
            isQuiescent: () => false,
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
                return { ok: true, action: { type: 'resign', slotIndex } };
            },
            getKvNamespace: () => ({ put: async () => {} }),
            kvKeyPrefix: 'test_game:',
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout: {
                presenceMs: 60_000,
                actionMs: 60_000,
                getPlayerSlots: () => [0],
                isPresenceHuman: () => true,
                isActionableHuman: () => true,
                createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
            }
        };

        const host = createTickRoomHost(
            {
                gameId: 'g1',
                doStorage,
                kv: { put: async () => {} },
                notifier,
                now: () => clock,
                createWebSocketPair: wsPair ? () => ({ client: wsPair.client, server: wsPair.server }) : undefined
            },
            adapter,
            { unused: true }
        );

        return {
            host,
            notifier,
            wsPair,
            advance: (ms: number) => {
                clock += ms;
            }
        };
    }

    async function startRoom(
        host: ReturnType<typeof setupClientDrive>['host'],
        wsPair: NonNullable<ReturnType<typeof setupClientDrive>['wsPair']>
    ) {
        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({
                    gameRecord: {
                        gameId: 'g1',
                        status: 'ACTIVE',
                        lastUpdateAt: 1000,
                        gameState: {
                            actionSeq: 0,
                            phase: 'playing',
                            alive: true,
                            score: 0,
                            tick: 0
                        }
                    }
                })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
    }

    it('does not broadcast tickFrame on alarm', async () => {
        const { host, wsPair, advance } = setupClientDrive({ withWebSocket: true });
        await startRoom(host, wsPair!);
        const afterSubscribe = wsPair!.serverMessages.length;

        advance(200);
        await host.alarm();

        const tickFrames = wsPair!.serverMessages
            .slice(afterSubscribe)
            .filter(
                (m): m is { type: string; action?: { type: string } } =>
                    typeof m === 'object' &&
                    m !== null &&
                    (m as { type?: string }).type === 'gameAction' &&
                    (m as { action?: { type: string } }).action?.type === 'tickFrame'
            );
        expect(tickFrames).toHaveLength(0);
    });

    it('stamps atTick; rejects forged finish; resign completes', async () => {
        const { host, wsPair, advance, notifier } = setupClientDrive({ withWebSocket: true });
        await startRoom(host, wsPair!);

        advance(150);
        await wsPair!.sendToServer({
            type: 'submitAction',
            action: { type: 'bump', slotIndex: 0 }
        });

        const actionMsg = [...wsPair!.serverMessages]
            .reverse()
            .find(
                (m): m is { type: string; action: { type: string; atTick?: number } } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameAction'
            );
        expect(actionMsg?.action.type).toBe('bump');
        expect(actionMsg?.action.atTick).toBe(3);

        await wsPair!.sendToServer({
            type: 'reportFinished',
            gameState: {
                actionSeq: 1,
                phase: 'finished',
                alive: false,
                score: 1,
                tick: 3
            },
            hash: 'forged'
        });
        expect(notifier.gameEnded).not.toHaveBeenCalled();

        await host.fetch(
            new Request('https://room/resign', {
                method: 'POST',
                body: JSON.stringify({ slotIndex: 0 })
            })
        );
        expect(notifier.gameEnded).toHaveBeenCalled();
    });

    it('resyncs on checksum mismatch', async () => {
        const { host, wsPair, advance } = setupClientDrive({
            withWebSocket: true,
            hashState: state => `${state.tick}:${state.score}:${state.phase}`
        });
        await startRoom(host, wsPair!);
        advance(100);
        const before = wsPair!.serverMessages.length;

        await wsPair!.sendToServer({
            type: 'stateChecksum',
            simTick: 2,
            hash: 'wrong-hash'
        });

        const snapshots = wsPair!.serverMessages
            .slice(before)
            .filter(
                (m): m is { type: string } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
            );
        expect(snapshots.length).toBeGreaterThanOrEqual(1);
    });

    it('accepts matching checksum without extra snapshot', async () => {
        const { host, wsPair, advance } = setupClientDrive({
            withWebSocket: true,
            hashState: state => `${state.tick}:${state.score}:${state.phase}`
        });
        await startRoom(host, wsPair!);
        advance(100);
        const before = wsPair!.serverMessages.length;

        await wsPair!.sendToServer({
            type: 'stateChecksum',
            simTick: 2,
            hash: '2:0:playing'
        });

        const snapshots = wsPair!.serverMessages
            .slice(before)
            .filter(
                (m): m is { type: string } =>
                    typeof m === 'object' && m !== null && (m as { type?: string }).type === 'gameSnapshot'
            );
        expect(snapshots).toHaveLength(0);
    });

    it('accepts reportFinished when action-log replay reaches finished', async () => {
        const { host, wsPair, advance, notifier } = setupClientDrive({
            withWebSocket: true,
            finishAtTick: 3,
            hashState: state => `${state.tick}:${state.phase}`
        });
        await startRoom(host, wsPair!);
        advance(200); // wall tick 4 — replay through tickFrames will finish at 3

        await wsPair!.sendToServer({
            type: 'reportFinished',
            gameState: {
                actionSeq: 0,
                phase: 'finished',
                alive: true,
                score: 0,
                tick: 3
            },
            hash: '3:finished'
        });

        expect(notifier.gameEnded).toHaveBeenCalled();
    });
});

describe('createTickRoomSharedStorePortFromWorkerUrl', () => {
    it('puts the completed record on the shared game-state worker', async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);
        try {
            const port = createTickRoomSharedStorePortFromWorkerUrl<{ gameId: string; status: string }>(
                'http://127.0.0.1:8787/'
            );
            await port.save({ gameId: 'wf-1', status: 'COMPLETED' });
            expect(fetchMock).toHaveBeenCalledOnce();
            const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
            expect(url).toBe('http://127.0.0.1:8787/state?gameId=wf-1');
            expect(init.method).toBe('PUT');
            expect(JSON.parse(String(init.body))).toEqual({
                gameRecord: { gameId: 'wf-1', status: 'COMPLETED' }
            });
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
