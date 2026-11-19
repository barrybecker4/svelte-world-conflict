import { describe, expect, it } from 'vitest';
import { updateCamera } from '#lib/client/camera/viewport.js';

describe('updateCamera', () => {
    const worldWidth = 6000;
    const worldHeight = 5000;
    const viewportWidth = 800;
    const viewportHeight = 600;

    it('follows the ship across a horizontal wrap without jumping', () => {
        let camera = { x: 5199, y: 2200 };

        camera = updateCamera(camera, 5999, 2500, viewportWidth, viewportHeight, worldWidth, worldHeight);
        const centerBeforeWrap = camera.x + viewportWidth / 2;

        camera = updateCamera(camera, 1, 2500, viewportWidth, viewportHeight, worldWidth, worldHeight);
        const centerAfterWrap = camera.x + viewportWidth / 2;

        expect(Math.abs(centerAfterWrap - centerBeforeWrap)).toBeLessThan(50);
    });
});
