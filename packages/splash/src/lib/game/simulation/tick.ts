import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SplashState } from '$lib/game/entities/gameTypes';
import { processSplashAI } from '$lib/game/ai/SplashAI';
import {
    applyPaintToSim,
    clearHostSim,
    ensureHostSim,
    syncScoresFromSim
} from '$lib/game/simulation/simHost';
import { sfxEventsFromAudioMetrics } from '$lib/game/simulation/sfxFromMetrics';
import { resolveWinners } from '$lib/game/simulation/winCondition';

function rechargePower(state: SplashState, dt: number): void {
    for (const seat of state.seats) {
        seat.power = Math.min(
            SPLASH_CONSTANTS.POWER_MAX,
            seat.power + state.settings.powerRegenPerSec * dt
        );
    }
}

export function simulateHostTick(state: SplashState, nowMs: number): void {
    state.sfxEvents = [];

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
    // Keep any paint cues from AI strokes this tick, then add fluid bed/splash.
    state.sfxEvents.push(...sfxEventsFromAudioMetrics(sim.audioMetrics()));

    state.tick += 1;

    if (state.matchEndsAt != null && nowMs >= state.matchEndsAt) {
        state.phase = 'finished';
        state.winnerSlotIndices = resolveWinners(state);
        state.sfxEvents = [];
        clearHostSim(state);
    }
}

export function paintOnHost(
    state: SplashState,
    slotIndex: number,
    mode: 'build' | 'destroy',
    cells: number[]
): void {
    if (state.phase !== 'playing') return;
    const sim = ensureHostSim(state);
    applyPaintToSim(state, sim, slotIndex, mode, cells);
    const packed = sim.packRenderSnapshot();
    state.fluid.occupancyB64 = packed.occupancyB64;
}
