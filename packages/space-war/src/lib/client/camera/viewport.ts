import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';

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
    viewportHeight: number
): CameraState {
    const centerX = camera.x + viewportWidth / 2;
    const centerY = camera.y + viewportHeight / 2;
    const dx = targetX - centerX;
    const dy = targetY - centerY;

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

export function getWrapOffsets(
    cameraX: number,
    cameraY: number,
    worldWidth: number,
    worldHeight: number,
    viewportWidth: number,
    viewportHeight: number
): Array<{ ox: number; oy: number }> {
    const offsets: Array<{ ox: number; oy: number }> = [{ ox: 0, oy: 0 }];

    const margin = 200;
    const left = cameraX - margin;
    const right = cameraX + viewportWidth + margin;
    const top = cameraY - margin;
    const bottom = cameraY + viewportHeight + margin;

    if (left < 0) offsets.push({ ox: worldWidth, oy: 0 });
    if (right > worldWidth) offsets.push({ ox: -worldWidth, oy: 0 });
    if (top < 0) offsets.push({ ox: 0, oy: worldHeight });
    if (bottom > worldHeight) offsets.push({ ox: 0, oy: -worldHeight });
    if (left < 0 && top < 0) offsets.push({ ox: worldWidth, oy: worldHeight });
    if (right > worldWidth && top < 0) offsets.push({ ox: -worldWidth, oy: worldHeight });
    if (left < 0 && bottom > worldHeight) offsets.push({ ox: worldWidth, oy: -worldHeight });
    if (right > worldWidth && bottom > worldHeight) offsets.push({ ox: -worldWidth, oy: -worldHeight });

    return offsets;
}

export { SPACE_WAR_CONSTANTS };
