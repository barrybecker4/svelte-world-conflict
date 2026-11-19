/**
 * Feedback loop for deployed 2P jank: one dropped gameAction freezes a client
 * (stale tank poses / control) until a room snapshot arrives — while the peer
 * keeps advancing. Tank Battle still uses tickSync 'action' + relayed inputs,
 * unlike Web Hockey (snapshot + relayClientActions: false).
 */
import { describe, expect, it, vi } from 'vitest';
import { createTickRoomMatchSession } from 'multiplayer-framework/client';
import type { GameSnapshotMessage, GameActionMessage } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { TankBattleSyncClient, cloneGameState } from '#lib/client/sync/TankBattleSyncClient.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import { reduceTankBattle } from '#lib/game/actions/reduce.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function makePlayers() {
    return [
        { name: 'P1', slotIndex: 0, color: '#f00', isAI: false },
        { name: 'P2', slotIndex: 1, color: '#0f0', isAI: false }
    ];
}

function fakeRoom() {
    let connected = true;
    let snapCb: ((msg: GameSnapshotMessage<TankBattleState>) => void) | null = null;
    let actionCb: ((msg: GameActionMessage<TankBattleAction>) => void) | null = null;
    let connCb: ((c: boolean) => void) | null = null;
    return {
        connect: vi.fn(async () => {}),
        disconnect: vi.fn(),
        isConnected: () => connected,
        startPingInterval: vi.fn(),
        requestSnapshot: vi.fn(),
        submitAction: vi.fn(),
        onGameSnapshot: (cb: typeof snapCb) => {
            snapCb = cb;
        },
        onGameAction: (cb: typeof actionCb) => {
            actionCb = cb;
        },
        onConnectionChange: (cb: typeof connCb) => {
            connCb = cb;
            cb?.(connected);
        },
        emitAction(seq: number, action: TankBattleAction) {
            actionCb?.({ type: 'gameAction', gameId: 'g1', seq, action });
        },
        emitSnapshot(state: TankBattleState) {
            snapCb?.({
                type: 'gameSnapshot',
                gameId: state.gameId,
                gameState: state,
                seq: state.actionSeq
            });
        }
    };
}

async function bootClient(initial: TankBattleState, slotIndex: number) {
    const room = fakeRoom();
    const sync = new TankBattleSyncClient();
    let view: TankBattleState = cloneGameState(initial);
    sync.onStateChange(state => {
        view = state;
    });
    sync.reset(cloneGameState(initial), initial.actionSeq);
    const session = createTickRoomMatchSession<TankBattleState, TankBattleAction>({
        room,
        sync,
        offlineMessage: 'offline',
        gapLostMessage: 'gap',
        onConnected: vi.fn(),
        onRoomError: vi.fn()
    });
    await session.start('g1', slotIndex);
    return { room, sync, getView: () => view, session };
}

describe('desync from seq gap (browser A vs B)', () => {
    it('one dropped action freezes P2 tank until snapshot; P1 keeps moving', async () => {
        let auth = createInitialState('g1', TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID, makePlayers());
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;

        const a = await bootClient(auth, 0);
        const b = await bootClient(auth, 1);

        let dropSeq: number | null = null;

        // Mix relayed inputs + tickFrames like production room traffic.
        const script: TankBattleAction[] = [];
        for (let i = 0; i < 40; i++) {
            if (i % 3 === 0) {
                script.push({ type: 'thrust', slotIndex: 0, direction: 'forwards' });
            } else if (i % 3 === 1) {
                script.push({ type: 'steer', slotIndex: 1, direction: 'left' });
            } else {
                script.push({ type: 'tickFrame' });
            }
        }

        for (let i = 0; i < script.length; i++) {
            const action = script[i]!;
            auth = reduceTankBattle(cloneGameState(auth), action);
            const seq = auth.actionSeq;

            a.room.emitAction(seq, action);

            if (i === 12) {
                dropSeq = seq; // B never sees this action → seq gap
                continue;
            }
            if (dropSeq !== null && seq > dropSeq) {
                b.room.emitAction(seq, action);
            } else if (dropSeq === null) {
                b.room.emitAction(seq, action);
            }
        }

        expect(dropSeq).not.toBeNull();
        expect(b.room.requestSnapshot).toHaveBeenCalled();

        const viewA = a.getView();
        const viewB = b.getView();
        expect(viewA.actionSeq).toBe(auth.actionSeq);
        expect(viewB.actionSeq).toBeLessThan(auth.actionSeq);

        const tank0Differ =
            Math.hypot(
                viewA.tanks[0]!.x - viewB.tanks[0]!.x,
                viewA.tanks[0]!.y - viewB.tanks[0]!.y
            ) > 0.5 || viewA.tanks[0]!.control.thrust !== viewB.tanks[0]!.control.thrust;
        const tank1Differ =
            viewA.tanks[1]!.control.steer !== viewB.tanks[1]!.control.steer ||
            Math.abs(viewA.tanks[1]!.angle - viewB.tanks[1]!.angle) > 0.01;

        expect(tank0Differ || tank1Differ).toBe(true);

        // Snapshot heals B (what production should do via requestSnapshot).
        b.room.emitSnapshot(cloneGameState(auth));
        const viewB2 = b.getView();
        expect(viewB2.actionSeq).toBe(auth.actionSeq);
        expect(viewB2.tanks[0]!.x).toBeCloseTo(viewA.tanks[0]!.x, 5);
        expect(viewB2.tanks[1]!.control.steer).toBe(viewA.tanks[1]!.control.steer);
    });

    it('missed P2 fire leaves B unable to see its own shot until snapshot', async () => {
        let auth = createInitialState('g1', TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID, makePlayers());
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;

        const a = await bootClient(auth, 0);
        const b = await bootClient(auth, 1);

        auth = reduceTankBattle(cloneGameState(auth), { type: 'fire', slotIndex: 1 });
        a.room.emitAction(auth.actionSeq, { type: 'fire', slotIndex: 1 });
        // B never receives its own fire ack/action.

        auth = reduceTankBattle(cloneGameState(auth), { type: 'tickFrame' });
        a.room.emitAction(auth.actionSeq, { type: 'tickFrame' });
        b.room.emitAction(auth.actionSeq, { type: 'tickFrame' }); // gap on fire → freeze

        expect(b.room.requestSnapshot).toHaveBeenCalled();
        expect(b.getView().bullets.length).toBe(0);
        expect(a.getView().bullets.length).toBeGreaterThan(0);

        b.room.emitSnapshot(cloneGameState(auth));
        expect(b.getView().bullets.length).toBe(a.getView().bullets.length);
    });

    it('tickSync snapshot heals a missed thrust without replaying it', async () => {
        let auth = createInitialState('g1', TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID, makePlayers());
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;

        const a = await bootClient(auth, 0);
        const b = await bootClient(auth, 1);

        auth = reduceTankBattle(cloneGameState(auth), {
            type: 'thrust',
            slotIndex: 0,
            direction: 'forwards'
        });
        a.room.emitAction(auth.actionSeq, {
            type: 'thrust',
            slotIndex: 0,
            direction: 'forwards'
        });
        b.room.emitAction(auth.actionSeq, {
            type: 'thrust',
            slotIndex: 0,
            direction: 'forwards'
        });

        auth = reduceTankBattle(cloneGameState(auth), {
            type: 'thrust',
            slotIndex: 1,
            direction: 'forwards'
        });
        a.room.emitAction(auth.actionSeq, {
            type: 'thrust',
            slotIndex: 1,
            direction: 'forwards'
        });
        // B never receives P2 thrust (would be a seq gap under action-relay mode).

        auth = reduceTankBattle(cloneGameState(auth), { type: 'tickFrame' });
        // Snapshot mode: host fans a tick snapshot instead of tickFrame gameAction.
        a.room.emitSnapshot(cloneGameState(auth));
        b.room.emitSnapshot(cloneGameState(auth));

        expect(b.room.requestSnapshot).not.toHaveBeenCalled();
        expect(b.getView().actionSeq).toBe(auth.actionSeq);
        expect(b.getView().tanks[1]!.control.thrust).toBe('forwards');
        expect(b.getView().tanks[0]!.x).toBeCloseTo(a.getView().tanks[0]!.x, 5);
    });

    it('relay-off: undelivered inputs do not freeze; tick snapshot keeps poses in sync', async () => {
        let auth = createInitialState('g1', TANK_BATTLE_CONSTANTS.DEFAULT_MAP_ID, makePlayers());
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;

        const a = await bootClient(auth, 0);
        const b = await bootClient(auth, 1);

        // Host applies inputs (actionSeq advances) but does not relay them.
        auth = reduceTankBattle(cloneGameState(auth), {
            type: 'thrust',
            slotIndex: 0,
            direction: 'forwards'
        });
        auth = reduceTankBattle(cloneGameState(auth), {
            type: 'steer',
            slotIndex: 1,
            direction: 'right'
        });
        auth = reduceTankBattle(cloneGameState(auth), { type: 'fire', slotIndex: 1 });
        auth = reduceTankBattle(cloneGameState(auth), { type: 'tickFrame' });

        a.room.emitSnapshot(cloneGameState(auth));
        b.room.emitSnapshot(cloneGameState(auth));

        expect(b.room.requestSnapshot).not.toHaveBeenCalled();
        expect(b.getView().actionSeq).toBe(auth.actionSeq);
        expect(b.getView().tanks[1]!.control.steer).toBe('right');
        expect(b.getView().bullets.length).toBe(a.getView().bullets.length);
        expect(b.getView().tanks[0]!.x).toBeCloseTo(a.getView().tanks[0]!.x, 5);
    });
});
