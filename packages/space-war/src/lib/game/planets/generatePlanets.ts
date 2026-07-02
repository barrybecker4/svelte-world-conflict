import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PlanetState } from '$lib/game/entities/gameTypes';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { wrappedDelta } from '$lib/game/simulation/toroidal';

export function generatePlanets(
    count: number,
    width: number,
    height: number,
    rng: RandomNumberGenerator
): PlanetState[] {
    const planets: PlanetState[] = [];
    const margin = SPACE_WAR_CONSTANTS.PLANET_RADIUS + 100;
    const maxAttempts = 200;

    for (let i = 0; i < count; i++) {
        let placed = false;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const x = margin + rng.next() * (width - margin * 2);
            const y = margin + rng.next() * (height - margin * 2);
            const overlaps = planets.some(p => {
                const { dist } = wrappedDelta(x, y, p.x, p.y, width, height);
                return dist < SPACE_WAR_CONSTANTS.PLANET_MIN_SEPARATION;
            });
            if (!overlaps) {
                planets.push({
                    id: `planet-${i}`,
                    x,
                    y,
                    radius: SPACE_WAR_CONSTANTS.PLANET_RADIUS,
                    mass: 1
                });
                placed = true;
                break;
            }
        }
        if (!placed) {
            planets.push({
                id: `planet-${i}`,
                x: width * (0.2 + i * 0.15),
                y: height * (0.3 + i * 0.1),
                radius: SPACE_WAR_CONSTANTS.PLANET_RADIUS,
                mass: 1
            });
        }
    }
    return planets;
}

export function isPositionClearOfPlanets(
    x: number,
    y: number,
    planets: PlanetState[],
    width: number,
    height: number,
    shipRadius = SPACE_WAR_CONSTANTS.SHIP_RADIUS
): boolean {
    for (const planet of planets) {
        const { dist } = wrappedDelta(x, y, planet.x, planet.y, width, height);
        if (dist < planet.radius + shipRadius + 20) return false;
    }
    return true;
}

export function findRandomSafePosition(
    planets: PlanetState[],
    width: number,
    height: number,
    rng: RandomNumberGenerator
): { x: number; y: number } {
    const margin = 80;
    for (let i = 0; i < 100; i++) {
        const x = margin + rng.next() * (width - margin * 2);
        const y = margin + rng.next() * (height - margin * 2);
        if (isPositionClearOfPlanets(x, y, planets, width, height)) {
            return { x, y };
        }
    }
    return { x: width / 2, y: height / 2 };
}
