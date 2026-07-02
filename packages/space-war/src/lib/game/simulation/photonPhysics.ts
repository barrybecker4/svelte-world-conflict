import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PhotonState, PlanetState } from '$lib/game/entities/gameTypes';
import { wrapPosition } from '$lib/game/simulation/toroidal';

const DT = SPACE_WAR_CONSTANTS.TICK_MS / 1000;

export function applyGravityToPhoton(
    photon: PhotonState,
    planets: PlanetState[],
    gravityMultiplier: number,
    width: number,
    height: number
): void {
    for (const planet of planets) {
        let dx = planet.x - photon.x;
        let dy = planet.y - photon.y;
        if (dx > width / 2) dx -= width;
        if (dx < -width / 2) dx += width;
        if (dy > height / 2) dy -= height;
        if (dy < -height / 2) dy += height;
        const distSq = dx * dx + dy * dy;
        if (distSq < 1) continue;
        const force = (SPACE_WAR_CONSTANTS.BASE_GRAVITY_STRENGTH * gravityMultiplier * planet.mass) / distSq;
        const dist = Math.sqrt(distSq);
        photon.vx += (force * dx) / dist * DT;
        photon.vy += (force * dy) / dist * DT;
    }
}

export function integratePhoton(photon: PhotonState, width: number, height: number): void {
    photon.x += photon.vx;
    photon.y += photon.vy;
    const wrapped = wrapPosition(photon.x, photon.y, width, height);
    photon.x = wrapped.x;
    photon.y = wrapped.y;
    photon.age++;
}
