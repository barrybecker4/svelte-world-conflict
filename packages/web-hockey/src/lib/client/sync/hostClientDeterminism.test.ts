/**
 * Feedback loop: host (in-place reduce) vs client (JSON-clone reduce) must stay
 * bit-identical on puck/scores after the same action stream. Divergence here
 * explains two browsers showing different goals until a snapshot.
 */
import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { reduceWebHockey } from '#lib/game/actions/reduce.js';
import { cloneGameState } from '#lib/client/sync/WebHockeySyncClient.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyAction } from '#lib/game/actions/types.js';

function bootPlaying(): WebHockeyState {
    const state = createInitialState(
        'det-1',
        [
            { name: 'P1', slotIndex: 0, color: '#f00', isAI: false },
            { name: 'P2', slotIndex: 1, color: '#0f0', isAI: false },
            {
                name: 'AI',
                slotIndex: 2,
                color: '#00f',
                isAI: true,
                difficulty: 'hard'
            }
        ],
        { tableSize: 3, scoreTo: 11, puckFriction: 'normal' }
    );
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    state.faceoffTicksRemaining = 0;
    state.puck.vx = 320;
    state.puck.vy = -180;
    state.lastTouchSlot = 2;
    return state;
}

function poseKey(s: WebHockeyState): string {
    const mallets = Object.keys(s.mallets)
        .map(Number)
        .sort((a, b) => a - b)
        .map(slot => {
            const m = s.mallets[slot]!;
            return `${slot}:${m.x.toFixed(6)},${m.y.toFixed(6)},${m.vx.toFixed(6)},${m.vy.toFixed(6)},${m.active}`;
        })
        .join('|');
    return [
        `t=${s.tick}`,
        `seq=${s.actionSeq}`,
        `phase=${s.phase}`,
        `puck=${s.puck.x.toFixed(6)},${s.puck.y.toFixed(6)},${s.puck.vx.toFixed(6)},${s.puck.vy.toFixed(6)}`,
        `scores=${JSON.stringify(s.scores)}`,
        `touch=${s.lastTouchSlot}`,
        mallets
    ].join(';');
}

describe('host vs client reduce determinism', () => {
    it('cloneGameState preserves puckStillTicks so dead-puck nudges stay deterministic', () => {
        const state = bootPlaying();
        state.puckStillTicks = 42;
        expect(cloneGameState(state).puckStillTicks).toBe(42);
    });

    it('in-place host and JSON-clone clients stay identical over 600 ticks + mallet samples', () => {
        let host = bootPlaying();
        let clientA = cloneGameState(host);
        let clientB = cloneGameState(host);

        const actions: WebHockeyAction[] = [];
        for (let i = 0; i < 600; i++) {
            actions.push({ type: 'tickFrame' });
            // Alternate human mallet samples (room-order interleaved with ticks).
            if (i % 3 === 0) {
                actions.push({
                    type: 'malletSample',
                    slotIndex: 0,
                    x: host.mallets[0]!.x + Math.sin(i * 0.2) * 8,
                    y: host.mallets[0]!.y + Math.cos(i * 0.15) * 8,
                    vx: Math.cos(i * 0.2) * 40,
                    vy: Math.sin(i * 0.15) * 40
                });
            }
            if (i % 3 === 1) {
                actions.push({
                    type: 'malletSample',
                    slotIndex: 1,
                    x: host.mallets[1]!.x + Math.cos(i * 0.18) * 8,
                    y: host.mallets[1]!.y + Math.sin(i * 0.22) * 8,
                    vx: Math.sin(i * 0.18) * 40,
                    vy: Math.cos(i * 0.22) * 40
                });
            }
        }

        let firstDiverge: { i: number; host: string; a: string; b: string } | null = null;
        for (let i = 0; i < actions.length; i++) {
            const action = actions[i]!;
            host = reduceWebHockey(host, action);
            clientA = reduceWebHockey(cloneGameState(clientA), action);
            clientB = reduceWebHockey(cloneGameState(clientB), action);

            const hk = poseKey(host);
            const ak = poseKey(clientA);
            const bk = poseKey(clientB);
            if (!firstDiverge && (hk !== ak || ak !== bk)) {
                firstDiverge = { i, host: hk, a: ak, b: bk };
                break;
            }
        }

        expect(firstDiverge).toBeNull();
        expect(clientA.scores).toEqual(host.scores);
        expect(clientB.scores).toEqual(host.scores);
    });
});
