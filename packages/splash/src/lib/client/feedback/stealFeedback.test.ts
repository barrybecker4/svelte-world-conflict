import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
    StealFeedbackTracker,
    majorityColorVote,
    fallbackSourceColorIndex,
    holeScreenPosition,
    STEAL_FEEDBACK_DEBOUNCE_MS
} from './stealFeedback';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { packSoupBase64 } from '#lib/mpm/pack.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { holeCentersForPlayers } from '#lib/game/simulation/arenaLayout.js';

function makeState(overrides: {
    phase?: SplashState['phase'];
    steals?: number[];
    soupNearHole?: { hole: number; foreignColor: number } | null;
}): SplashState {
    const steals = overrides.steals ?? [0, 0];
    const players = steals.map((stealVolume, i) => ({
        slotIndex: i,
        name: `P${i}`,
        color: SPLASH_CONSTANTS.PLAYER_COLORS[i]!,
        isAI: false,
        stealVolume,
        ownDrained: 0
    }));

    let soupB64 = '';
    let particleCount = 0;
    if (overrides.soupNearHole) {
        const n = SPLASH_CONSTANTS.GRID_N;
        const { hole, foreignColor } = overrides.soupNearHole;
        const centers = holeCentersForPlayers(steals.length, n);
        const holeX = (centers[hole]! + 0.5) / n;
        const count = 8;
        const posX = new Float32Array(count);
        const posY = new Float32Array(count);
        const color = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
            posX[i] = holeX;
            posY[i] = 0.01 + i * 0.002;
            color[i] = foreignColor;
        }
        soupB64 = packSoupBase64(count, posX, posY, color);
        particleCount = count;
    }

    return {
        gameId: 'test',
        actionSeq: 0,
        phase: overrides.phase ?? 'playing',
        players,
        seats: players.map(p => ({
            slotIndex: p.slotIndex,
            power: 100,
            paintMode: 'build' as const,
            paintIndicator: { cell: 0, mode: 'build' as const, active: false },
            active: true
        })),
        settings: {
            matchMinutes: 2,
            renderMethod: 'particle',
            powerRegenPerSec: 10,
            spawnSpeed: 0.75,
            viscosity: 0.35,
            maxParticles: 3500,
            gridN: SPLASH_CONSTANTS.GRID_N
        },
        fluid: { soupB64, occupancyB64: '', particleCount },
        sfxEvents: [],
        tick: 0,
        winnerSlotIndices: [],
        countdownEndsAt: null,
        matchEndsAt: null,
        matchStartedAt: null,
        rngSeed: 1,
        rngState: 1
    };
}

describe('majorityColorVote', () => {
    it('returns null for empty votes', () => {
        expect(majorityColorVote(new Map())).toBeNull();
    });

    it('picks the highest count, then lower index on ties', () => {
        expect(
            majorityColorVote(
                new Map([
                    [2, 5],
                    [1, 5],
                    [0, 3]
                ])
            )
        ).toBe(1);
    });
});

describe('fallbackSourceColorIndex', () => {
    it('wraps to the next player', () => {
        expect(fallbackSourceColorIndex(0, 3)).toBe(1);
        expect(fallbackSourceColorIndex(2, 3)).toBe(0);
    });
});

describe('StealFeedbackTracker', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('ignores the initial hydration snapshot', () => {
        const onEmit = vi.fn();
        const tracker = new StealFeedbackTracker({ onEmit, debounceMs: 100 });
        tracker.observe(makeState({ steals: [5, 0] }));
        vi.advanceTimersByTime(200);
        expect(onEmit).not.toHaveBeenCalled();
        tracker.destroy();
    });

    it('aggregates steal deltas and emits once after debounce', () => {
        const onEmit = vi.fn();
        const tracker = new StealFeedbackTracker({
            onEmit,
            debounceMs: STEAL_FEEDBACK_DEBOUNCE_MS
        });

        tracker.observe(makeState({ steals: [0, 0] }));
        tracker.observe(
            makeState({
                steals: [3, 0],
                soupNearHole: { hole: 0, foreignColor: 1 }
            })
        );
        tracker.observe(
            makeState({
                steals: [7, 0],
                soupNearHole: { hole: 0, foreignColor: 1 }
            })
        );

        expect(onEmit).not.toHaveBeenCalled();
        vi.advanceTimersByTime(STEAL_FEEDBACK_DEBOUNCE_MS);
        expect(onEmit).toHaveBeenCalledTimes(1);
        expect(onEmit).toHaveBeenCalledWith({
            holeIndex: 0,
            amount: 7,
            sourceColorIndex: 1
        });
        tracker.destroy();
    });

    it('does not emit more than once per debounce window per hole', () => {
        const onEmit = vi.fn();
        const tracker = new StealFeedbackTracker({ onEmit, debounceMs: 1000 });

        tracker.observe(makeState({ steals: [0, 0] }));
        tracker.observe(makeState({ steals: [2, 0] }));
        vi.advanceTimersByTime(1000);
        expect(onEmit).toHaveBeenCalledTimes(1);

        tracker.observe(makeState({ steals: [5, 0] }));
        vi.advanceTimersByTime(1000);
        expect(onEmit).toHaveBeenCalledTimes(2);
        expect(onEmit).toHaveBeenLastCalledWith(
            expect.objectContaining({ holeIndex: 0, amount: 3 })
        );
        tracker.destroy();
    });

    it('ignores non-playing phases for popups', () => {
        const onEmit = vi.fn();
        const tracker = new StealFeedbackTracker({ onEmit, debounceMs: 100 });
        tracker.observe(makeState({ steals: [0, 0] }));
        tracker.observe(makeState({ phase: 'finished', steals: [20, 0] }));
        vi.advanceTimersByTime(200);
        expect(onEmit).not.toHaveBeenCalled();
        tracker.destroy();
    });
});

describe('holeScreenPosition', () => {
    it('maps hole centers into the canvas client rect', () => {
        const canvas = {
            getBoundingClientRect: () => ({
                left: 100,
                top: 50,
                width: 800,
                height: 400
            })
        } as HTMLCanvasElement;

        const pos = holeScreenPosition(canvas, 0, 2, 80);
        expect(pos.x).toBeGreaterThan(100);
        expect(pos.x).toBeLessThan(500);
        expect(pos.y).toBeGreaterThan(50);
        expect(pos.y).toBeLessThan(450);
    });
});
