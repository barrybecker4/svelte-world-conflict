import type { PaintMode } from '$lib/game/constants/gameConstants';
import type { SfxEvent, SplashState } from '$lib/game/entities/gameTypes';

/** Record a build/destroy cue when occupancy paint actually changed cells. */
export function pushPaintSfx(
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
    // Paint strokes are their own update — don't keep prior fluid cues or they'd re-fire.
    state.sfxEvents = [event];
}
