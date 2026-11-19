import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { PlanetState } from '#lib/game/entities/gameTypes.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { wrappedDelta } from '#lib/game/simulation/toroidal.js';

const { PLANET_RADIUS, PLANET_RADIUS_MIN, PLANET_RADIUS_MAX, PLANET_MIN_SEPARATION } = SPACE_WAR_CONSTANTS;

/** Minimum clear space between planet surfaces (derived from default-size center separation). */
const PLANET_SURFACE_GAP = PLANET_MIN_SEPARATION - PLANET_RADIUS * 2;

export function planetMassFromRadius(radius: number): number {
    return (radius / PLANET_RADIUS) ** 2;
}

function randomPlanetRadius(rng: RandomNumberGenerator): number {
    const span = PLANET_RADIUS_MAX - PLANET_RADIUS_MIN;
    return Math.round(PLANET_RADIUS_MIN + rng.next() * span);
}

function planetsOverlap(
    x: number,
    y: number,
    radius: number,
    planets: PlanetState[],
    width: number,
    height: number
): boolean {
    return planets.some(planet => {
        const { dist } = wrappedDelta(x, y, planet.x, planet.y, width, height);
        return dist < planet.radius + radius + PLANET_SURFACE_GAP;
    });
}

function findNonOverlappingPosition(
    radius: number,
    planets: PlanetState[],
    width: number,
    height: number,
    rng: RandomNumberGenerator,
    maxAttempts = 200
): { x: number; y: number } | null {
    const margin = PLANET_RADIUS_MAX + 100;
    if (width < margin * 2 || height < margin * 2) return null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const x = margin + rng.next() * (width - margin * 2);
        const y = margin + rng.next() * (height - margin * 2);
        if (!planetsOverlap(x, y, radius, planets, width, height)) {
            return { x, y };
        }
    }

    const step = 40;
    const candidates: { x: number; y: number }[] = [];
    for (let x = margin; x <= width - margin; x += step) {
        for (let y = margin; y <= height - margin; y += step) {
            if (!planetsOverlap(x, y, radius, planets, width, height)) {
                candidates.push({ x, y });
            }
        }
    }
    if (candidates.length === 0) return null;
    return candidates[Math.floor(rng.next() * candidates.length)]!;
}

export function generatePlanets(
    count: number,
    width: number,
    height: number,
    rng: RandomNumberGenerator
): PlanetState[] {
    const planets: PlanetState[] = [];

    const specs = Array.from({ length: count }, (_, i) => {
        const radius = randomPlanetRadius(rng);
        return { index: i, radius, mass: planetMassFromRadius(radius) };
    });
    specs.sort((a, b) => b.radius - a.radius);

    for (const spec of specs) {
        const position = findNonOverlappingPosition(spec.radius, planets, width, height, rng);
        if (!position) continue;
        planets.push({
            id: `planet-${spec.index}`,
            x: position.x,
            y: position.y,
            radius: spec.radius,
            mass: spec.mass
        });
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
    const margin = PLANET_RADIUS_MAX + 20;
    for (let i = 0; i < 100; i++) {
        const x = margin + rng.next() * (width - margin * 2);
        const y = margin + rng.next() * (height - margin * 2);
        if (isPositionClearOfPlanets(x, y, planets, width, height)) {
            return { x, y };
        }
    }
    return { x: width / 2, y: height / 2 };
}
