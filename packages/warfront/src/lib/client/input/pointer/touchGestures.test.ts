import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    cancelLongPress,
    createLongPressTracker,
    LONG_PRESS_MS,
    noteLongPressMove,
    touchAimClientPoint,
    TOUCH_PLACE_OFFSET_Y
} from '#lib/client/input/pointer/touchGestures.js';

describe('touchGestures', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('offsets touch aim upward and leaves mouse unchanged', () => {
        expect(touchAimClientPoint(100, 200, 'mouse')).toEqual({ x: 100, y: 200 });
        expect(touchAimClientPoint(100, 200, 'touch')).toEqual({
            x: 100,
            y: 200 - TOUCH_PLACE_OFFSET_Y
        });
    });

    it('fires long-press after the hold threshold', () => {
        vi.useFakeTimers();
        const onFire = vi.fn();
        const tracker = createLongPressTracker(1, 10, 10, 'touch', onFire);
        vi.advanceTimersByTime(LONG_PRESS_MS - 1);
        expect(onFire).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onFire).toHaveBeenCalledOnce();
        expect(tracker.fired).toBe(true);
        cancelLongPress(tracker);
    });

    it('cancels long-press when the finger moves past slop', () => {
        vi.useFakeTimers();
        const onFire = vi.fn();
        const tracker = createLongPressTracker(1, 10, 10, 'touch', onFire);
        noteLongPressMove(tracker, 10 + 10, 10);
        vi.advanceTimersByTime(LONG_PRESS_MS + 50);
        expect(onFire).not.toHaveBeenCalled();
        expect(tracker.cancelled).toBe(true);
    });
});
