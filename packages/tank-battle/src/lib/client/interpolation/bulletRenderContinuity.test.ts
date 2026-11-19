import { describe, expect, it } from 'vitest';
import {
    advanceRenderSnapshots,
    resolveBulletRenderPos,
    sampleRenderSnapshot,
    stateToPositionSnapshot,
    type PositionSnapshot,
    type TimedPositionSnapshot
} from './snapshotInterpolation';
import type { BulletState, TankBattleState } from '#lib/game/entities/gameTypes.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function makeState(bullets: BulletState[], tick = 0): TankBattleState {
    return {
        gameId: 'g',
        phase: 'playing',
        gameplaySettings: { bulletDamage: 10, tankSpeed: 7, bulletSpeed: 20 },
        countdownTicksRemaining: 0,
        mapId: 'arena-classic',
        arenaWidth: 800,
        arenaHeight: 600,
        players: [],
        tanks: {},
        walls: [],
        bullets,
        eliminated: [],
        tick,
        nextBulletId: bullets.length + 1,
        rngSeed: 'g',
        rngState: null,
        actionSeq: 0
    } as TankBattleState;
}

/**
 * Mirrors TankBattleGame.pushRenderSnapshots: advance A/B then sample immediately
 * so the canvas never draws a new bullet from authoritative coords alone.
 */
function pushAndSample(
    prevA: TimedPositionSnapshot | null,
    prevB: TimedPositionSnapshot | null,
    currentRender: PositionSnapshot | null,
    prev: TankBattleState,
    next: TankBattleState,
    now: number,
    tickMs: number
): { a: TimedPositionSnapshot; b: TimedPositionSnapshot; render: PositionSnapshot; t: number } {
    const advanced = advanceRenderSnapshots({
        prevA,
        prevB,
        currentRender,
        fallbackPrev: stateToPositionSnapshot(prev),
        next: stateToPositionSnapshot(next),
        now,
        tickMs
    });
    const sampled = sampleRenderSnapshot(advanced.a, advanced.b, now, tickMs);
    return { a: advanced.a, b: advanced.b, render: sampled.snapshot, t: sampled.t };
}

describe('bullet render continuity on fire tick', () => {
    const tickMs = 50;
    const muzzleX = 100;

    it('stale render positions fall back to authoritative pose (the race)', () => {
        const bullet: BulletState = {
            id: 'b-1',
            x: muzzleX,
            y: 200,
            vx: 20,
            vy: 0,
            ownerId: 0,
            age: 1
        };
        const stale: PositionSnapshot = { tick: 1, entities: {}, projectiles: [] };
        expect(resolveBulletRenderPos(bullet, stale)).toEqual({ x: muzzleX, y: 200 });
    });

    it('immediate sample after push draws a newly spawned bullet at the muzzle', () => {
        const prev = makeState([], 10);
        const next = makeState(
            [
                {
                    id: 'b-1',
                    x: muzzleX,
                    y: 200,
                    vx: 20,
                    vy: 0,
                    ownerId: 0,
                    age: 1
                }
            ],
            11
        );

        const { render, t } = pushAndSample(
            {
                state: stateToPositionSnapshot(prev),
                time: 1000
            },
            {
                state: stateToPositionSnapshot(prev),
                time: 1000
            },
            stateToPositionSnapshot(prev),
            prev,
            next,
            1060,
            tickMs
        );

        expect(t).toBeCloseTo(0);
        const drawn = resolveBulletRenderPos(next.bullets[0]!, render);
        expect(drawn.x).toBeCloseTo(muzzleX);
        expect(drawn.y).toBeCloseTo(200);
    });

    it('does not place a muzzle-spawned bullet behind the barrel', () => {
        const prev = makeState([], 10);
        const next = makeState(
            [
                {
                    id: 'b-1',
                    x: muzzleX,
                    y: 200,
                    vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.max,
                    vy: 0,
                    ownerId: 0,
                    age: 1
                }
            ],
            11
        );

        const { render } = pushAndSample(null, null, null, prev, next, 1000, tickMs);
        const drawn = resolveBulletRenderPos(next.bullets[0]!, render);
        expect(drawn.x).toBeGreaterThanOrEqual(muzzleX - 0.01);
    });
});
