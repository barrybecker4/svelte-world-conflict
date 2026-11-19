/**
 * Differential loop: one dropped gameAction freezes a client (stale scores/poses)
 * until a room snapshot arrives — matching side-by-side browser desync reports.
 *
 * With Web Hockey `relayClientActions: false`, mallet samples are not relayed as
 * gameActions; peers heal solely via tick snapshots (see last test).
 */
import { describe, expect, it, vi } from 'vitest';
import { createTickRoomMatchSession } from 'multiplayer-framework/client';
import type { GameSnapshotMessage, GameActionMessage } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { WebHockeySyncClient, cloneGameState } from '#lib/client/sync/WebHockeySyncClient.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyAction } from '#lib/game/actions/types.js';
import { reduceWebHockey } from '#lib/game/actions/reduce.js';
import {
    isSlimTickTable,
    projectWebHockeyTickSnapshot
} from '#lib/game/sync/projectTickSnapshot.js';

function makePlayers() {
    return [
        { name: 'P1', slotIndex: 0, color: '#f00', isAI: false },
        { name: 'P2', slotIndex: 1, color: '#0f0', isAI: false },
        { name: 'AI', slotIndex: 2, color: '#00f', isAI: true, difficulty: 'hard' as const }
    ];
}

function fakeRoom() {
    let connected = true;
    let snapCb: ((msg: GameSnapshotMessage<WebHockeyState>) => void) | null = null;
    let actionCb: ((msg: GameActionMessage<WebHockeyAction>) => void) | null = null;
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
        emitAction(seq: number, action: WebHockeyAction) {
            actionCb?.({ type: 'gameAction', gameId: 'g1', seq, action });
        },
        emitSnapshot(state: WebHockeyState) {
            snapCb?.({
                type: 'gameSnapshot',
                gameId: state.gameId,
                gameState: state,
                seq: state.actionSeq
            });
        },
        setConnected(c: boolean) {
            connected = c;
            connCb?.(c);
        }
    };
}

async function bootClient(initial: WebHockeyState) {
    const room = fakeRoom();
    const sync = new WebHockeySyncClient();
    let view: WebHockeyState = cloneGameState(initial);
    sync.onStateChange(state => {
        view = state;
    });
    sync.reset(cloneGameState(initial), initial.actionSeq);
    const session = createTickRoomMatchSession<WebHockeyState, WebHockeyAction>({
        room,
        sync,
        offlineMessage: 'offline',
        gapLostMessage: 'gap',
        onConnected: vi.fn(),
        onRoomError: vi.fn()
    });
    await session.start('g1', 0);
    return { room, sync, getView: () => view, session };
}

describe('desync from seq gap (browser A vs B)', () => {
    it('one dropped tick freezes scores/poses until snapshot; peer keeps advancing', async () => {
        let auth = createInitialState('g1', makePlayers(), { tableSize: 3 });
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;
        auth.faceoffTicksRemaining = 0;
        // Give the AI something to chase and a last-touch so goals can score.
        auth.puck.vx = 280;
        auth.puck.vy = -120;
        auth.lastTouchSlot = 2;

        const a = await bootClient(auth);
        const b = await bootClient(auth);

        const delivered: { seq: number; action: WebHockeyAction }[] = [];
        let dropSeq: number | null = null;

        for (let i = 0; i < 90; i++) {
            const action: WebHockeyAction = { type: 'tickFrame' };
            auth = reduceWebHockey(cloneGameState(auth), action);
            const seq = auth.actionSeq;
            delivered.push({ seq, action });

            a.room.emitAction(seq, action);

            if (i === 20) {
                dropSeq = seq; // B never sees this action
                continue;
            }
            if (dropSeq !== null && seq > dropSeq) {
                // After the drop, B either gaps (ignored) or is waiting on snapshot.
                b.room.emitAction(seq, action);
            } else if (dropSeq === null) {
                b.room.emitAction(seq, action);
            }
        }

        expect(dropSeq).not.toBeNull();
        expect(b.room.requestSnapshot).toHaveBeenCalled();

        // A follows auth; B is frozen behind (stale scores and/or puck).
        const viewA = a.getView();
        const viewB = b.getView();
        expect(viewA.actionSeq).toBe(auth.actionSeq);
        expect(viewB.actionSeq).toBeLessThan(auth.actionSeq);

        const scoresDiffer =
            JSON.stringify(viewA.scores) !== JSON.stringify(viewB.scores);
        const puckDiffer =
            Math.hypot(viewA.puck.x - viewB.puck.x, viewA.puck.y - viewB.puck.y) > 1 ||
            Math.hypot(viewA.puck.vx - viewB.puck.vx, viewA.puck.vy - viewB.puck.vy) > 1;
        const malletsDiffer = Object.keys(viewA.mallets).some(k => {
            const slot = Number(k);
            const ma = viewA.mallets[slot]!;
            const mb = viewB.mallets[slot]!;
            return Math.hypot(ma.x - mb.x, ma.y - mb.y) > 1;
        });

        expect(scoresDiffer || puckDiffer || malletsDiffer).toBe(true);

        // Snapshot brings B back in sync (what the user sees when "something changes").
        b.room.emitSnapshot(cloneGameState(auth));
        const viewB2 = b.getView();
        expect(viewB2.actionSeq).toBe(auth.actionSeq);
        expect(viewB2.scores).toEqual(viewA.scores);
        expect(viewB2.puck.x).toBeCloseTo(viewA.puck.x, 5);
        expect(viewB2.puck.y).toBeCloseTo(viewA.puck.y, 5);
    });

    it('tickSync snapshot heals a missed malletSample without replaying it', async () => {
        let auth = createInitialState('g1', makePlayers(), { tableSize: 3 });
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;
        auth.faceoffTicksRemaining = 0;
        auth.puck.vx = 200;
        auth.puck.vy = -90;
        auth.lastTouchSlot = 0;

        const a = await bootClient(auth);
        const b = await bootClient(auth);

        auth = reduceWebHockey(cloneGameState(auth), {
            type: 'malletSample',
            slotIndex: 0,
            x: auth.mallets[0]!.x + 5,
            y: auth.mallets[0]!.y,
            vx: 50,
            vy: 0
        });
        const sample1: WebHockeyAction = {
            type: 'malletSample',
            slotIndex: 0,
            x: auth.mallets[0]!.x,
            y: auth.mallets[0]!.y,
            vx: 50,
            vy: 0
        };
        a.room.emitAction(auth.actionSeq, sample1);
        b.room.emitAction(auth.actionSeq, sample1);

        auth = reduceWebHockey(cloneGameState(auth), {
            type: 'malletSample',
            slotIndex: 1,
            x: auth.mallets[1]!.x - 4,
            y: auth.mallets[1]!.y + 2,
            vx: -30,
            vy: 20
        });
        a.room.emitAction(auth.actionSeq, {
            type: 'malletSample',
            slotIndex: 1,
            x: auth.mallets[1]!.x,
            y: auth.mallets[1]!.y,
            vx: -30,
            vy: 20
        });
        // B never receives this malletSample (seq gap).

        auth = reduceWebHockey(cloneGameState(auth), { type: 'tickFrame' });
        a.room.emitSnapshot(cloneGameState(auth));
        b.room.emitSnapshot(cloneGameState(auth));

        expect(b.getView().actionSeq).toBe(auth.actionSeq);
        expect(b.getView().scores).toEqual(a.getView().scores);
        expect(b.getView().puck.x).toBeCloseTo(a.getView().puck.x, 5);
        expect(b.getView().mallets[1]!.x).toBeCloseTo(a.getView().mallets[1]!.x, 5);
    });

    it('relay-off: undelivered mallet samples do not freeze; slim tick snapshot keeps scores in sync', async () => {
        let auth = createInitialState('g1', makePlayers(), { tableSize: 3 });
        auth.phase = 'playing';
        auth.countdownTicksRemaining = 0;
        auth.faceoffTicksRemaining = 0;
        auth.puck.vx = 200;
        auth.puck.vy = -90;
        auth.lastTouchSlot = 0;

        const a = await bootClient(auth);
        const b = await bootClient(auth);

        // Host applies mallet samples (actionSeq advances) but does not relay them.
        auth = reduceWebHockey(cloneGameState(auth), {
            type: 'malletSample',
            slotIndex: 0,
            x: auth.mallets[0]!.x + 8,
            y: auth.mallets[0]!.y,
            vx: 40,
            vy: 0
        });
        auth = reduceWebHockey(cloneGameState(auth), {
            type: 'malletSample',
            slotIndex: 1,
            x: auth.mallets[1]!.x - 6,
            y: auth.mallets[1]!.y + 3,
            vx: -20,
            vy: 10
        });
        auth = reduceWebHockey(cloneGameState(auth), { type: 'tickFrame' });

        const slim = projectWebHockeyTickSnapshot(auth);
        expect(isSlimTickTable(slim.table)).toBe(true);
        expect(JSON.stringify(slim).length).toBeLessThan(JSON.stringify(auth).length * 0.85);

        // Neither client received mallet gameActions — only the projected tick snapshot.
        a.room.emitSnapshot(slim);
        b.room.emitSnapshot(slim);

        expect(a.getView().actionSeq).toBe(auth.actionSeq);
        expect(b.getView().actionSeq).toBe(auth.actionSeq);
        expect(b.getView().scores).toEqual(a.getView().scores);
        expect(b.getView().puck.x).toBeCloseTo(a.getView().puck.x, 5);
        expect(b.getView().mallets[0]!.x).toBeCloseTo(a.getView().mallets[0]!.x, 5);
        // Geometry restored from bootstrap full table.
        expect(b.getView().table.walls.length).toBeGreaterThan(0);
        expect(b.getView().table.vertices.length).toBeGreaterThan(0);
        expect(a.room.requestSnapshot).not.toHaveBeenCalled();
        expect(b.room.requestSnapshot).not.toHaveBeenCalled();
    });
});
