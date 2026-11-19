import { TOUCH_SLOP_PX } from '#lib/client/input/pointer/multiTouchCamera.js';

/** Hold duration before long-press fires (map context / place-and-stay / produce auto-build). */
export const LONG_PRESS_MS = 400;

/** Upward screen offset so the placement ghost stays visible above the finger. */
export const TOUCH_PLACE_OFFSET_Y = 56;

export interface LongPressTracker {
    pointerId: number;
    startX: number;
    startY: number;
    pointerType: string;
    timer: ReturnType<typeof setTimeout> | null;
    fired: boolean;
    cancelled: boolean;
}

export function createLongPressTracker(
    pointerId: number,
    x: number,
    y: number,
    pointerType: string,
    onFire: () => void,
    ms: number = LONG_PRESS_MS
): LongPressTracker {
    const tracker: LongPressTracker = {
        pointerId,
        startX: x,
        startY: y,
        pointerType,
        timer: null,
        fired: false,
        cancelled: false
    };
    tracker.timer = setTimeout(() => {
        if (tracker.cancelled) return;
        tracker.fired = true;
        onFire();
    }, ms);
    return tracker;
}

export function noteLongPressMove(tracker: LongPressTracker | null, x: number, y: number): void {
    if (!tracker || tracker.fired || tracker.cancelled) return;
    if (Math.hypot(x - tracker.startX, y - tracker.startY) > TOUCH_SLOP_PX) {
        cancelLongPress(tracker);
    }
}

export function cancelLongPress(tracker: LongPressTracker | null): void {
    if (!tracker || tracker.cancelled) return;
    tracker.cancelled = true;
    if (tracker.timer !== null) {
        clearTimeout(tracker.timer);
        tracker.timer = null;
    }
}

/** Client point for placement preview: offset upward for touch aiming. */
export function touchAimClientPoint(
    clientX: number,
    clientY: number,
    pointerType: string
): { x: number; y: number } {
    if (pointerType !== 'touch') return { x: clientX, y: clientY };
    return { x: clientX, y: clientY - TOUCH_PLACE_OFFSET_Y };
}
