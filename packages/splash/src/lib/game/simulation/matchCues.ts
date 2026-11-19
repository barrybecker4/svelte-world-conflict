import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { PaintMode } from '#lib/game/constants/gameConstants.js';
import type { SfxEvent, SplashState } from '#lib/game/entities/gameTypes.js';

export type AudioMetrics = {
    impactSum: number;
    impactMax: number;
    hitCount: number;
    meanSpeed: number;
};

function clampIntensity(v: number): number {
    return Math.max(0.08, Math.min(1, v));
}

/** Clear Match cues at the start of a host tick (or on finish). */
export function beginTickCues(state: SplashState): void {
    state.sfxEvents = [];
}

export function clearMatchCues(state: SplashState): void {
    state.sfxEvents = [];
}

/**
 * Record a Paint stroke Match cue. Replaces the list so leftover fluid cues
 * from a prior tick do not re-fire on a paint-only state update.
 */
export function recordPaintCue(
    state: SplashState,
    mode: PaintMode,
    paintedCount: number
): void {
    if (paintedCount <= 0) return;
    const intensity = Math.max(0.2, Math.min(1, paintedCount / 6));
    const event: SfxEvent =
        mode === 'build'
            ? { kind: 'build', intensity }
            : { kind: 'destroy', intensity };
    state.sfxEvents = [event];
}

/** Map host MPM audio metrics → fluid Match cues for one tick. */
export function cuesFromAudioMetrics(metrics: AudioMetrics): SfxEvent[] {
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

/**
 * Append fluid Match cues after AI Paint strokes may have recorded on this tick.
 * Does not wipe existing paint cues.
 */
export function publishHostTickCues(state: SplashState, metrics: AudioMetrics): void {
    state.sfxEvents.push(...cuesFromAudioMetrics(metrics));
}
