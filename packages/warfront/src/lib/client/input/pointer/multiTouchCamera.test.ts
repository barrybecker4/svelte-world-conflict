import { describe, expect, it } from 'vitest';
import {
    applyMultiTouchDown,
    applyMultiTouchMove,
    applyMultiTouchUp,
    createMultiTouchSession,
    midpointAndDistance,
    TWO_FINGER_TAP_MS
} from '#lib/client/input/pointer/multiTouchCamera.js';

describe('multiTouchCamera', () => {
    it('computes midpoint and distance', () => {
        const sample = midpointAndDistance({ id: 1, x: 0, y: 0 }, { id: 2, x: 40, y: 30 });
        expect(sample.midX).toBe(20);
        expect(sample.midY).toBe(15);
        expect(sample.distance).toBe(50);
    });

    it('aborts one-finger when the second touch joins', () => {
        const session = createMultiTouchSession();
        expect(applyMultiTouchDown(session, 1, 100, 100, 0).abortOneFinger).toBe(false);
        expect(applyMultiTouchDown(session, 2, 140, 100, 10).abortOneFinger).toBe(true);
        expect(session.multiActive).toBe(true);
    });

    it('reports pan and pinch from two-finger move', () => {
        const session = createMultiTouchSession();
        applyMultiTouchDown(session, 1, 100, 100, 0);
        applyMultiTouchDown(session, 2, 140, 100, 0);
        const result = applyMultiTouchMove(session, 2, 180, 100);
        expect(result.kind).toBe('panZoom');
        if (result.kind !== 'panZoom') return;
        expect(result.panDx).toBe(20);
        expect(result.panDy).toBe(0);
        expect(result.zoomFactor).toBeCloseTo(2, 5);
        expect(session.didCamera).toBe(true);
    });

    it('detects a two-finger tap with low travel', () => {
        const session = createMultiTouchSession();
        applyMultiTouchDown(session, 1, 100, 100, 0);
        applyMultiTouchDown(session, 2, 120, 100, 5);
        expect(applyMultiTouchUp(session, 1, 50).kind).toBe('continue');
        expect(applyMultiTouchUp(session, 2, 80).kind).toBe('twoFingerTap');
    });

    it('does not treat a pan as a two-finger tap', () => {
        const session = createMultiTouchSession();
        applyMultiTouchDown(session, 1, 100, 100, 0);
        applyMultiTouchDown(session, 2, 140, 100, 0);
        applyMultiTouchMove(session, 1, 160, 140);
        expect(applyMultiTouchUp(session, 1, 100).kind).toBe('continue');
        expect(applyMultiTouchUp(session, 2, 120).kind).toBe('ended');
    });

    it('does not treat a slow multi-touch as a tap', () => {
        const session = createMultiTouchSession();
        applyMultiTouchDown(session, 1, 100, 100, 0);
        applyMultiTouchDown(session, 2, 120, 100, 0);
        applyMultiTouchUp(session, 1, 10);
        expect(applyMultiTouchUp(session, 2, TWO_FINGER_TAP_MS + 50).kind).toBe('ended');
    });
});
