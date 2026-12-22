import { describe, expect, it } from 'vitest';
import type { Planet } from '#lib/game/entities/gameTypes.js';
import { findPlanetAtPosition } from './svgCoordinates.js';

function makePlanet(overrides: Partial<Planet> & Pick<Planet, 'id' | 'position'>): Planet {
    return {
        name: `Planet ${overrides.id}`,
        volume: 27,
        ships: 5,
        ownerId: null,
        resources: 0,
        ...overrides
    };
}

describe('findPlanetAtPosition', () => {
    it('returns undefined when no planet is within the hit radius', () => {
        const planets = [makePlanet({ id: 1, position: { x: 100, y: 100 } })];
        expect(findPlanetAtPosition(planets, 200, 200)).toBeUndefined();
    });

    it('finds a planet when the pointer is within the default click radius', () => {
        const planets = [makePlanet({ id: 1, position: { x: 100, y: 100 } })];
        expect(findPlanetAtPosition(planets, 110, 100)?.id).toBe(1);
    });

    it('picks the nearest planet when multiple are within hit range', () => {
        const planets = [
            makePlanet({ id: 1, position: { x: 100, y: 100 } }),
            makePlanet({ id: 2, position: { x: 120, y: 100 } })
        ];
        // Closer to planet 2 (distance 5) than planet 1 (distance 15)
        expect(findPlanetAtPosition(planets, 125, 100)?.id).toBe(2);
    });

    it('still resolves a planet under an overlapping armada-like offset from center', () => {
        // Simulates releasing on an armada badge offset above a planet center
        const target = makePlanet({ id: 7, position: { x: 250, y: 250 } });
        const planets = [
            makePlanet({ id: 1, position: { x: 50, y: 50 } }),
            target,
            makePlanet({ id: 3, position: { x: 400, y: 400 } })
        ];
        expect(findPlanetAtPosition(planets, 250, 236)?.id).toBe(7);
    });

    it('uses the planet visual hit area when larger than the default click radius', () => {
        const largePlanet = makePlanet({
            id: 9,
            position: { x: 300, y: 300 },
            volume: 1000 // cbrt(1000)*scale yields a radius > 22 for typical PLANET_RADIUS_SCALE
        });
        const planets = [largePlanet];
        // Just outside the default 30px click radius, but still on a large planet body
        expect(findPlanetAtPosition(planets, 300 + 35, 300)?.id).toBe(9);
    });
});
