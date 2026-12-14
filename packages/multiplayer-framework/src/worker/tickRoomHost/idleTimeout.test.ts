import { describe, expect, it, vi } from 'vitest';
import { createTickRoomHost } from './createTickRoomHost';
import { createFakeDoStorage } from './fakeDoStorage';
import type { TickRoomAdapter, TickRoomNotifyPort, TickRoomRecord, TickRoomSharedStorePort } from './types';
import { TICK_ROOM_STORAGE_KEY } from './types';

interface TestPlayer {
    slotIndex: number;
    isAI: boolean;
}

interface TestMallet {
    active: boolean;
    x: number;
    y: number;
}

interface TestTank {
    alive: boolean;
    hp: number;
}

interface TestState {
    actionSeq: number;
    phase: string;
    players: TestPlayer[];
    mallets: Record<number, TestMallet>;
    tanks: Record<number, TestTank>;
    endReason?: 'idle_timeout';
}

type TestAction =
    | { type: 'tickFrame' }
    | { type: 'malletSample'; slotIndex: number; x: number; y: number }
    | { type: 'tankMove'; slotIndex: number; x: number; y: number }
    | { type: 'eliminateMallet'; slotIndex: number }
    | { type: 'destroyTank'; slotIndex: number }
    | { type: 'idleTimeout' };

type TestRecord = TickRoomRecord<TestState>;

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

describe('Idle timeout policy - action tracking', () => {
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
                players: [
                    { slotIndex: 0, isAI: false },
                    { slotIndex: 1, isAI: false }
                ],
                mallets: {
                    0: { active: true, x: 100, y: 100 },
                    1: { active: true, x: 200, y: 200 }
                },
                tanks: {
                    0: { alive: true, hp: 100 },
                    1: { alive: true, hp: 100 }
                },
                ...gameStateOverrides
            }
        };
    }

    function setup(gameType: 'mallet' | 'tank') {
        const doStorage = createFakeDoStorage();
        const notifier: TickRoomNotifyPort<TestState, TestAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const sharedStore: TickRoomSharedStorePort<TestRecord> = {
            save: vi.fn(async () => {})
        };
        const wsPair = createFakeWebSocketPair();

        let clock = 10_000;

        const adapter: TickRoomAdapter<{ unused: true }, TestRecord, TestState, TestAction> = {
            roomName: `Test${gameType === 'mallet' ? 'Mallet' : 'Tank'}Room`,
            tickMs: 33,
            reduce(state, action) {
                state.actionSeq += 1;
                if (action.type === 'malletSample') {
                    const mallet = state.mallets[action.slotIndex];
                    if (mallet?.active) {
                        mallet.x = action.x;
                        mallet.y = action.y;
                    }
                }
                if (action.type === 'tankMove') {
                    const tank = state.tanks[action.slotIndex];
                    if (tank?.alive) {
                        // Movement happened
                    }
                }
                if (action.type === 'eliminateMallet') {
                    const mallet = state.mallets[action.slotIndex];
                    if (mallet) mallet.active = false;
                }
                if (action.type === 'destroyTank') {
                    const tank = state.tanks[action.slotIndex];
                    if (tank) {
                        tank.alive = false;
                        tank.hp = 0;
                    }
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
                const a = raw as Record<string, unknown>;
                const type = a.type;
                const slotIndex = typeof a.slotIndex === 'number' ? a.slotIndex : null;
                if (slotIndex === null) return null;

                if (type === 'malletSample' && gameType === 'mallet') {
                    const x = typeof a.x === 'number' ? a.x : 0;
                    const y = typeof a.y === 'number' ? a.y : 0;
                    return { type: 'malletSample', slotIndex, x, y };
                }
                if (type === 'tankMove' && gameType === 'tank') {
                    const x = typeof a.x === 'number' ? a.x : 0;
                    const y = typeof a.y === 'number' ? a.y : 0;
                    return { type: 'tankMove', slotIndex, x, y };
                }
                return null;
            },
            validateResign: () => ({ ok: false, status: 400, error: 'Not implemented' }),
            getKvNamespace: () => ({
                put: async () => {}
            }),
            kvKeyPrefix: 'test_game:',
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout: {
                presenceMs: 60_000,
                actionMs: 60_000,
                getPlayerSlots: state => state.players.map(p => p.slotIndex),
                isPresenceHuman(state, slotIndex) {
                    const player = state.players.find(p => p.slotIndex === slotIndex);
                    return !!player && !player.isAI;
                },
                isActionableHuman(state, slotIndex) {
                    const player = state.players.find(p => p.slotIndex === slotIndex);
                    if (!player || player.isAI || state.phase !== 'playing') return false;
                    if (gameType === 'mallet') {
                        return !!state.mallets[slotIndex]?.active;
                    } else {
                        return !!state.tanks[slotIndex]?.alive;
                    }
                },
                isActionIdlePhase: state => state.phase === 'playing',
                hasActiveAI: state =>
                    state.players.some(p => {
                        if (!p.isAI) return false;
                        if (gameType === 'mallet') {
                            return !!state.mallets[p.slotIndex]?.active;
                        } else {
                            return !!state.tanks[p.slotIndex]?.alive;
                        }
                    }),
                createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
            }
        };

        const host = createTickRoomHost(
            {
                gameId: 'g1',
                doStorage,
                kv: { put: async () => {} },
                notifier,
                sharedStore,
                now: () => clock,
                createWebSocketPair: () => ({ client: wsPair.client, server: wsPair.server })
            },
            adapter,
            { unused: true }
        );

        return {
            host,
            doStorage,
            wsPair,
            advance: (ms: number) => (clock += ms)
        };
    }

    it('Web Hockey: mallet actions prevent idle timeout even when one player is eliminated', async () => {
        const { host, doStorage, wsPair, advance } = setup('mallet');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(5_000);
        await wsPair.sendToServer({ type: 'eliminateMallet', slotIndex: 1 });
        await host.alarm();

        advance(8_000);
        await wsPair.sendToServer({
            type: 'submitAction',
            action: { type: 'malletSample', slotIndex: 0, x: 150, y: 150 }
        });
        await host.alarm();

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.endReason).toBeUndefined();
    });

    it('Web Hockey: idle timeout fires when no actions from active players', async () => {
        const { host, doStorage, wsPair, advance } = setup('mallet');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(60_001);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
    });

    it('Tank Battle: tank movement prevents idle timeout even when one tank is destroyed', async () => {
        const { host, doStorage, wsPair, advance } = setup('tank');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(5_000);
        await wsPair.sendToServer({ type: 'destroyTank', slotIndex: 1 });
        await host.alarm();

        advance(8_000);
        await wsPair.sendToServer({
            type: 'submitAction',
            action: { type: 'tankMove', slotIndex: 0, x: 50, y: 50 }
        });
        await host.alarm();

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.endReason).toBeUndefined();
    });

    it('Tank Battle: idle timeout fires when no actions from alive tanks', async () => {
        const { host, doStorage, wsPair, advance } = setup('tank');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(60_001);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
    });

    it('Continuous mallet input prevents idle timeout over extended play', async () => {
        const { host, doStorage, wsPair, advance } = setup('mallet');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        for (let i = 0; i < 20; i++) {
            advance(8_000);
            await wsPair.sendToServer({
                type: 'submitAction',
                action: { type: 'malletSample', slotIndex: 0, x: 100 + i, y: 100 + i }
            });
            await host.alarm();
        }

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
    });

    it('Continuous tank input prevents idle timeout over extended play', async () => {
        const { host, doStorage, wsPair, advance } = setup('tank');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        for (let i = 0; i < 20; i++) {
            advance(8_000);
            await wsPair.sendToServer({
                type: 'submitAction',
                action: { type: 'tankMove', slotIndex: 0, x: 10 + i, y: 10 + i }
            });
            await host.alarm();
        }

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();
        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
    });

    it('30s of static input does not cause idle timeout', async () => {
        const { host, doStorage, wsPair, advance } = setup('mallet');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        // Player presses down at position (150, 150)
        await wsPair.sendToServer({
            type: 'submitAction',
            action: { type: 'malletSample', slotIndex: 0, x: 150, y: 150 }
        });
        await host.alarm();

        // Player holds at same position for 30 seconds (no movement, no new actions)
        advance(30_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        // With 60s timeout, 30s of no input should NOT timeout
        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored).toBeDefined();
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.endReason).toBeUndefined();
    });

    it('60+ seconds of no input causes idle timeout', async () => {
        const { host, doStorage, wsPair, advance } = setup('mallet');

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        // Player sends one action then goes completely idle
        await wsPair.sendToServer({
            type: 'submitAction',
            action: { type: 'malletSample', slotIndex: 0, x: 150, y: 150 }
        });
        await host.alarm();

        // Complete inactivity for 61 seconds
        advance(61_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        // Should timeout after 60s
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
    });

    it('AI presence prevents idle timeout even when human is idle', async () => {
        const { host, doStorage, wsPair, advance } = setup('tank');

        const recordWithAI = makeRecord({
            gameState: {
                players: [
                    { slotIndex: 0, isAI: false },
                    { slotIndex: 1, isAI: true }
                ]
            }
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: recordWithAI })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(61_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored).toBeDefined();
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.endReason).toBeUndefined();
    });

    it('Eliminated AI does not prevent idle timeout', async () => {
        const { host, doStorage, wsPair, advance } = setup('tank');

        const recordWithAI = makeRecord({
            gameState: {
                players: [
                    { slotIndex: 0, isAI: false },
                    { slotIndex: 1, isAI: true }
                ],
                tanks: {
                    0: { alive: true, hp: 100 },
                    1: { alive: false, hp: 0 }
                }
            }
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: recordWithAI })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(61_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
    });
});

describe('Idle timeout — resignAbsent presence policy', () => {
    type ResignAction = TestAction | { type: 'resign'; slotIndex: number };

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
                players: [
                    { slotIndex: 0, isAI: false },
                    { slotIndex: 1, isAI: false }
                ],
                mallets: {
                    0: { active: true, x: 100, y: 100 },
                    1: { active: true, x: 200, y: 200 }
                },
                tanks: {
                    0: { alive: true, hp: 100 },
                    1: { alive: true, hp: 100 }
                },
                ...gameStateOverrides
            }
        };
    }

    function setup(opts?: { presenceMs?: number; presenceWarnMs?: number; actionMs?: number }) {
        const doStorage = createFakeDoStorage();
        const notifier: TickRoomNotifyPort<TestState, ResignAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const sharedStore: TickRoomSharedStorePort<TestRecord> = {
            save: vi.fn(async () => {})
        };
        const wsPair = createFakeWebSocketPair();
        let clock = 10_000;

        const presenceMs = opts?.presenceMs ?? 20_000;
        const presenceWarnMs = opts?.presenceWarnMs ?? 10_000;

        const adapter: TickRoomAdapter<{ unused: true }, TestRecord, TestState, ResignAction> = {
            roomName: 'ResignAbsentRoom',
            tickMs: 33,
            reduce(state, action) {
                state.actionSeq += 1;
                if (action.type === 'resign') {
                    const mallet = state.mallets[action.slotIndex];
                    if (mallet) mallet.active = false;
                    const active = Object.values(state.mallets).filter(m => m.active).length;
                    if (active < 2) {
                        state.phase = 'finished';
                    }
                }
                if (action.type === 'idleTimeout') {
                    state.phase = 'finished';
                    state.endReason = 'idle_timeout';
                }
            },
            isQuiescent: () => false,
            createTickAction: () => ({ type: 'tickFrame' }),
            parseClientAction: () => null,
            validateResign(record, slotIndex) {
                if (!record.gameState || record.gameState.phase === 'finished') {
                    return { ok: false, status: 400, error: 'Game not active' };
                }
                const mallet = record.gameState.mallets[slotIndex];
                if (!mallet?.active) {
                    return { ok: false, status: 400, error: 'Already eliminated' };
                }
                return { ok: true, action: { type: 'resign', slotIndex } };
            },
            getKvNamespace: () => ({ put: async () => {} }),
            kvKeyPrefix: 'test_game:',
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout: {
                presenceMs,
                presenceWarnMs,
                actionMs: opts?.actionMs,
                absentHumanPolicy: 'resignAbsent',
                getPlayerSlots: state => state.players.map(p => p.slotIndex),
                isPresenceHuman(state, slotIndex) {
                    const player = state.players.find(p => p.slotIndex === slotIndex);
                    if (!player || player.isAI) return false;
                    return !!state.mallets[slotIndex]?.active;
                },
                isActionableHuman(state, slotIndex) {
                    const player = state.players.find(p => p.slotIndex === slotIndex);
                    if (!player || player.isAI || state.phase !== 'playing') return false;
                    return !!state.mallets[slotIndex]?.active;
                },
                isActionIdlePhase: state => state.phase === 'playing',
                createIdleTimeoutAction: () => ({ type: 'idleTimeout' })
            }
        };

        const host = createTickRoomHost(
            {
                gameId: 'g1',
                doStorage,
                kv: { put: async () => {} },
                notifier,
                sharedStore,
                now: () => clock,
                createWebSocketPair: () => ({ client: wsPair.client, server: wsPair.server })
            },
            adapter,
            { unused: true }
        );

        return {
            host,
            doStorage,
            notifier,
            wsPair,
            advance: (ms: number) => {
                clock += ms;
            }
        };
    }

    it('resigns only the silent seat; match continues for other present players', async () => {
        const { host, doStorage, wsPair, advance } = setup({ presenceMs: 20_000, presenceWarnMs: 10_000 });

        // Three humans: resigning one silent seat must not end the match.
        const threePlayer = makeRecord({
            gameState: {
                players: [
                    { slotIndex: 0, isAI: false },
                    { slotIndex: 1, isAI: false },
                    { slotIndex: 2, isAI: false }
                ],
                mallets: {
                    0: { active: true, x: 100, y: 100 },
                    1: { active: true, x: 200, y: 200 },
                    2: { active: true, x: 300, y: 300 }
                }
            }
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: threePlayer })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        // Slots 0+2 stay present; slot 1 never connects → ages from seed.
        advance(19_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 2 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
        await host.alarm();
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeDefined();

        advance(2_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 2 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
        await host.alarm();

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored).toBeDefined();
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.mallets[1]?.active).toBe(false);
        expect(stored?.gameState?.mallets[0]?.active).toBe(true);
        expect(stored?.gameState?.mallets[2]?.active).toBe(true);
        expect(stored?.gameState?.endReason).toBeUndefined();
    });

    it('broadcasts playerAway before resigning a silent seat', async () => {
        const { host, wsPair, advance } = setup({ presenceMs: 20_000, presenceWarnMs: 10_000 });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
        wsPair.serverMessages.length = 0;

        advance(10_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        const away = wsPair.serverMessages.find(
            (m): m is { type: string; slotIndex: number; resignInMs: number } =>
                !!m && typeof m === 'object' && (m as { type?: string }).type === 'playerAway'
        );
        expect(away).toBeDefined();
        expect(away!.slotIndex).toBe(1);
        expect(away!.resignInMs).toBeGreaterThan(0);
    });

    it('broadcasts playerBack when a warned seat pings again', async () => {
        const wsA = createFakeWebSocketPair();
        const doStorage = createFakeDoStorage();
        const notifier: TickRoomNotifyPort<TestState, ResignAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        let clock = 10_000;
        let pairIndex = 0;
        const pairs = [wsA, createFakeWebSocketPair()];

        const adapter: TickRoomAdapter<{ unused: true }, TestRecord, TestState, ResignAction> = {
            roomName: 'ResignAbsentWarnRoom',
            tickMs: 33,
            reduce(state, action) {
                state.actionSeq += 1;
                if (action.type === 'resign') {
                    const mallet = state.mallets[action.slotIndex];
                    if (mallet) mallet.active = false;
                }
                if (action.type === 'idleTimeout') {
                    state.phase = 'finished';
                    state.endReason = 'idle_timeout';
                }
            },
            isQuiescent: () => false,
            createTickAction: () => ({ type: 'tickFrame' }),
            parseClientAction: () => null,
            validateResign(record, slotIndex) {
                if (!record.gameState?.mallets[slotIndex]?.active) {
                    return { ok: false, status: 400, error: 'Already eliminated' };
                }
                return { ok: true, action: { type: 'resign', slotIndex } };
            },
            getKvNamespace: () => ({ put: async () => {} }),
            kvKeyPrefix: 'test_game:',
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout: {
                presenceMs: 30_000,
                presenceWarnMs: 10_000,
                absentHumanPolicy: 'resignAbsent',
                getPlayerSlots: state => state.players.map(p => p.slotIndex),
                isPresenceHuman(state, slotIndex) {
                    const player = state.players.find(p => p.slotIndex === slotIndex);
                    return !!player && !player.isAI && !!state.mallets[slotIndex]?.active;
                },
                isActionableHuman: () => false,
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
                createWebSocketPair: () => {
                    const pair = pairs[pairIndex++] ?? createFakeWebSocketPair();
                    return { client: pair.client, server: pair.server };
                }
            },
            adapter,
            { unused: true }
        );

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsA.sendToServer({ type: 'subscribe', slotIndex: 0 });
        const wsB = pairs[1]!;
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsB.sendToServer({ type: 'subscribe', slotIndex: 1 });

        clock += 10_000;
        await wsA.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        const awayOnA = wsA.serverMessages.some(
            m => !!m && typeof m === 'object' && (m as { type?: string }).type === 'playerAway'
        );
        expect(awayOnA).toBe(true);

        wsA.serverMessages.length = 0;
        await wsB.sendToServer({ type: 'ping', timestamp: 1 });
        const back = wsA.serverMessages.find(
            m => !!m && typeof m === 'object' && (m as { type?: string }).type === 'playerBack'
        );
        expect(back).toEqual({ type: 'playerBack', slotIndex: 1 });
    });

    it('does not action-timeout when actionMs is omitted (presence-only policy)', async () => {
        const { host, doStorage, wsPair, advance } = setup({
            presenceMs: 90_000,
            presenceWarnMs: 45_000
            // no actionMs
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        // Simulate defending without mallet samples for >60s while still present.
        for (let i = 0; i < 8; i++) {
            advance(10_000);
            await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
            // Keep slot 1 "present" via subscribe refresh at start only — advance under presenceMs
            // by re-seeding through an extra ping from a second connection is unnecessary:
            // stamp both at start; ping slot 0; manually we need slot 1 not to expire.
            // Re-subscribe as slot 1 on same socket would overwrite — use ping only for 0 and
            // re-note slot 1 by sending a subscribe from the same session switching slots...
            await wsPair.sendToServer({ type: 'subscribe', slotIndex: 1 });
            await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
            await host.alarm();
        }

        const stored = await doStorage.get<TestRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored).toBeDefined();
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.endReason).toBeUndefined();
    });

    it('finishes cleanly when every human seat goes silent', async () => {
        const { host, doStorage, notifier, wsPair, advance } = setup({
            presenceMs: 15_000,
            presenceWarnMs: 8_000
        });

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord() })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=g1')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(16_000);
        await host.alarm();

        // First stale resign may leave one active seat that is also stale → resign → finish.
        expect(await doStorage.get(TICK_ROOM_STORAGE_KEY)).toBeUndefined();
        expect(notifier.gameEnded).toHaveBeenCalled();
    });
});
