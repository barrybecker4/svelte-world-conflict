import { describe, expect, it } from 'vitest';
import { clampCamera, createCamera, fitZoom, screenToWorld, zoomAt } from '#lib/client/camera/camera.js';

describe('camera', () => {
    it('screenToWorld maps viewport center to camera position', () => {
        const camera = createCamera(100, 200, 1);
        expect(screenToWorld(camera, 400, 300, 800, 600)).toEqual({ x: 100, y: 200 });
    });

    it('zoomAt keeps the world point under the cursor stationary', () => {
        const camera = createCamera(400, 300, 1);
        const before = screenToWorld(camera, 100, 100, 800, 600);
        zoomAt(camera, 2, 100, 100, 800, 600);
        const after = screenToWorld(camera, 100, 100, 800, 600);
        expect(after.x).toBeCloseTo(before.x);
        expect(after.y).toBeCloseTo(before.y);
    });

    it('clampCamera centers when the view covers the whole arena', () => {
        const camera = createCamera(0, 0, 0.1);
        clampCamera(camera, 800, 600, 800, 600);
        expect(camera.x).toBe(400);
        expect(camera.y).toBe(300);
    });

    it('fitZoom returns a zoom that fits the arena', () => {
        const z = fitZoom(2000, 1000, 800, 600);
        expect(z).toBeLessThanOrEqual(800 / 2000);
        expect(z).toBeGreaterThan(0);
    });
});
