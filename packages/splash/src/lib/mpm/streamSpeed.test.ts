import { describe, it, expect } from 'vitest';
import { SplashSim } from '#lib/mpm/SplashSim.js';
import { SPLASH_CONSTANTS, streamSpeedSimParams } from '#lib/game/constants/gameConstants.js';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { ensureHostSim, clearHostSim } from '#lib/game/simulation/simHost.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function firstBottomSimSec(spawnSpeed: number): number {
    const stream = streamSpeedSimParams(spawnSpeed);
    const sim = new SplashSim({
        colorCount: 1,
        seed: 42,
        params: {
            maxParticles: 200,
            drainPerColorPerSec: 0,
            spawnSpeed: stream.spawnSpeed,
            gravity: stream.gravity,
            emitPerColorPerSec: stream.emitPerColorPerSec,
            fixedSubsteps: 48
        }
    });
    const tickSec = 48 * 1.5e-4;
    for (let steps = 1; steps <= 400; steps++) {
        sim.stepTick(0.1);
        if (sim.count === 0) continue;
        let minY = 1;
        for (let p = 0; p < sim.count; p++) minY = Math.min(minY, sim.posY[p]!);
        if (minY < 0.15) return steps * tickSec;
    }
    throw new Error(`Particles never reached the bottom at spawnSpeed=${spawnSpeed}`);
}

describe('streamSpeedSimParams', () => {
    it('scales gravity and emit with the stream speed slider', () => {
        const slow = streamSpeedSimParams(SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.min);
        const mid = streamSpeedSimParams(SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.default);
        const fast = streamSpeedSimParams(SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.max);

        expect(mid.gravity).toBe(SPLASH_CONSTANTS.GRAVITY);
        expect(mid.emitPerColorPerSec).toBe(SPLASH_CONSTANTS.EMIT_PER_COLOR_PER_SEC);
        expect(Math.abs(fast.gravity)).toBeGreaterThan(Math.abs(slow.gravity) * 2);
        expect(fast.emitPerColorPerSec).toBeGreaterThan(slow.emitPerColorPerSec * 2);
    });

    it('makes min vs max stream speed produce clearly different fall times', () => {
        const slowT = firstBottomSimSec(SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.min);
        const fastT = firstBottomSimSec(SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.max);
        // Without gravity scaling this ratio was ~1.18 — require a clear gap.
        expect(slowT / fastT).toBeGreaterThan(2);
    });

    it('applies scaled gravity when creating the host sim from settings', () => {
        const players: Player[] = [
            {
                slotIndex: 0,
                name: 'A',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ];
        const state = createInitialState('stream-speed', players, { spawnSpeed: 1.5 });
        clearHostSim(state);
        const sim = ensureHostSim(state);
        const expected = streamSpeedSimParams(1.5);
        expect(sim.params.spawnSpeed).toBe(expected.spawnSpeed);
        expect(sim.params.gravity).toBe(expected.gravity);
        expect(sim.params.emitPerColorPerSec).toBe(expected.emitPerColorPerSec);
        clearHostSim(state);
    });
});
