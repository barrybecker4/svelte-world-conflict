import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { processSplashAI } from '#lib/game/ai/SplashAI.js';
import { clearHostSim, ensureHostSim, syncScoresFromSim } from '#lib/game/simulation/simHost.js';
import {
    beginTickCues,
    clearMatchCues,
    publishHostTickCues
} from '#lib/game/simulation/matchCues.js';
import { resolveWinners } from '#lib/game/simulation/winCondition.js';

function rechargePower(state: SplashState, dt: number): void {
    for (const seat of state.seats) {
        seat.power = Math.min(
            SPLASH_CONSTANTS.POWER_MAX,
            seat.power + state.settings.powerRegenPerSec * dt
        );
    }
}

export function simulateHostTick(state: SplashState, nowMs: number): void {
    beginTickCues(state);

    if (state.phase === 'countdown') {
        if (state.countdownEndsAt != null && nowMs >= state.countdownEndsAt) {
            state.phase = 'playing';
            state.matchStartedAt = nowMs;
            state.matchEndsAt = nowMs + state.settings.matchMinutes * 60_000;
        }
        return;
    }

    if (state.phase !== 'playing') return;

    const dt = SPLASH_CONSTANTS.TICK_MS / 1000;
    rechargePower(state, dt);

    const sim = ensureHostSim(state);
    processSplashAI(state, sim);
    sim.rngState = state.rngState;
    sim.stepTick(dt);
    syncScoresFromSim(state, sim);

    const packed = sim.packRenderSnapshot();
    state.fluid = {
        soupB64: packed.soupB64,
        occupancyB64: packed.occupancyB64,
        particleCount: packed.particleCount
    };
    publishHostTickCues(state, sim.audioMetrics());

    state.tick += 1;

    if (state.matchEndsAt != null && nowMs >= state.matchEndsAt) {
        state.phase = 'finished';
        state.winnerSlotIndices = resolveWinners(state);
        clearMatchCues(state);
        clearHostSim(state);
    }
}
