import { describe, expect, it } from 'vitest';
import {
    ZOOM_MAX,
    ZOOM_MIN,
    clampZoom,
    recenterCameraForZoom,
    stepZoom,
    worldViewportSize
} from '$lib/client/camera/viewportZoom';

describe('viewportZoom', () => {
    it('clamps zoom to min and max', () => {
        expect(clampZoom(0.5)).toBe(ZOOM_MIN);
        expect(clampZoom(2)).toBe(ZOOM_MAX);
        expect(clampZoom(1)).toBe(1);
    });

    it('steps zoom in and out', () => {
        expect(stepZoom(1, 'in')).toBeGreaterThan(1);
        expect(stepZoom(1, 'out')).toBeLessThan(1);
        expect(stepZoom(ZOOM_MAX, 'in')).toBe(ZOOM_MAX);
        expect(stepZoom(ZOOM_MIN, 'out')).toBe(ZOOM_MIN);
    });

    it('computes world viewport size from screen size and zoom', () => {
        expect(worldViewportSize(800, 1)).toBe(800);
        expect(worldViewportSize(800, 2)).toBe(400);
    });

    it('recenters camera when zoom changes', () => {
        const camera = { x: 100, y: 200 };
        const screenWidth = 800;
        const screenHeight = 600;
        const oldZoom = 1;
        const newZoom = 1.25;

        const recentered = recenterCameraForZoom(
            camera,
            screenWidth,
            screenHeight,
            oldZoom,
            newZoom
        );

        const oldCenterX = camera.x + worldViewportSize(screenWidth, oldZoom) / 2;
        const newCenterX = recentered.x + worldViewportSize(screenWidth, newZoom) / 2;
        expect(newCenterX).toBeCloseTo(oldCenterX);

        const oldCenterY = camera.y + worldViewportSize(screenHeight, oldZoom) / 2;
        const newCenterY = recentered.y + worldViewportSize(screenHeight, newZoom) / 2;
        expect(newCenterY).toBeCloseTo(oldCenterY);
    });
});
