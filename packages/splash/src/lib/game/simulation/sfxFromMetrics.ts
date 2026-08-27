import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SfxEvent } from '$lib/game/entities/gameTypes';

function clampIntensity(v: number): number {
    return Math.max(0.08, Math.min(1, v));
}

/** Map host MPM audio metrics → one-tick SFX cues for clients. */
export function sfxEventsFromAudioMetrics(metrics: {
    impactSum: number;
    impactMax: number;
    hitCount: number;
    meanSpeed: number;
}): SfxEvent[] {
    const events: SfxEvent[] = [];

    const flowIntensity = clampIntensity(metrics.meanSpeed / SPLASH_CONSTANTS.FLOW_SFX_FULL_SPEED);
    events.push({ kind: 'flow', intensity: flowIntensity });

    const cluster =
        metrics.hitCount >= SPLASH_CONSTANTS.SPLASH_SFX_MIN_HITS ||
        metrics.impactMax >= SPLASH_CONSTANTS.SPLASH_SFX_FULL_IMPACT * 0.85;
    if (!cluster) return events;

    const fromMax = metrics.impactMax / SPLASH_CONSTANTS.SPLASH_SFX_FULL_IMPACT;
    const fromEnergy = metrics.impactSum / SPLASH_CONSTANTS.SPLASH_SFX_FULL_ENERGY;
    events.push({
        kind: 'splash',
        intensity: clampIntensity(Math.max(fromMax, fromEnergy))
    });
    return events;
}
