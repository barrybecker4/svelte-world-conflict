import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { toroidalDelta1D } from '#lib/game/simulation/toroidal.js';

export interface CameraState {
    x: number;
    y: number;
}

const DEAD_ZONE = 40;
const LERP = 0.12;

export function updateCamera(
    camera: CameraState,
    targetX: number,
    targetY: number,
    viewportWidth: number,
    viewportHeight: number,
    worldWidth: number,
    worldHeight: number
): CameraState {
    const centerX = camera.x + viewportWidth / 2;
    const centerY = camera.y + viewportHeight / 2;
    const dx = toroidalDelta1D(centerX, targetX, worldWidth);
    const dy = toroidalDelta1D(centerY, targetY, worldHeight);

    let newCenterX = centerX;
    let newCenterY = centerY;

    if (Math.abs(dx) > DEAD_ZONE) {
        newCenterX += (dx - Math.sign(dx) * DEAD_ZONE) * LERP;
    }
    if (Math.abs(dy) > DEAD_ZONE) {
        newCenterY += (dy - Math.sign(dy) * DEAD_ZONE) * LERP;
    }

    return {
        x: newCenterX - viewportWidth / 2,
        y: newCenterY - viewportHeight / 2
    };
}

export { SPACE_WAR_CONSTANTS };
