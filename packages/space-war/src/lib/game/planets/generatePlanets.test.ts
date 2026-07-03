import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import { generatePlanets, planetMassFromRadius } from '$lib/game/planets/generatePlanets';
import { wrappedDelta } from '$lib/game/simulation/toroidal';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

describe('planetMassFromRadius', () => {
    it('uses default mass 1 at radius 80', () => {
        expect(planetMassFromRadius(80)).toBe(1);
    });

    it('scales with area', () => {
        expect(planetMassFromRadius(40)).toBe(0.25);
        expect(planetMassFromRadius(100)).toBeCloseTo(1.5625);
    });
});

describe('generatePlanets', () => {
    it('assigns radii within configured range', () => {
        const rng = new RandomNumberGenerator('planet-size-test');
        const planets = generatePlanets(8, 4000, 3000, rng);
        for (const planet of planets) {
            expect(planet.radius).toBeGreaterThanOrEqual(SPACE_WAR_CONSTANTS.PLANET_RADIUS_MIN);
            expect(planet.radius).toBeLessThanOrEqual(SPACE_WAR_CONSTANTS.PLANET_RADIUS_MAX);
            expect(planet.mass).toBeCloseTo(planetMassFromRadius(planet.radius));
        }
    });

    it('never overlaps even on small worlds with max planets', () => {
        const minGap =
            SPACE_WAR_CONSTANTS.PLANET_MIN_SEPARATION - SPACE_WAR_CONSTANTS.PLANET_RADIUS * 2;

        for (let seed = 0; seed < 500; seed++) {
            const rng = new RandomNumberGenerator(`overlap-${seed}`);
            const width = 1000;
            const height = 700;
            const planets = generatePlanets(10, width, height, rng);

            for (let i = 0; i < planets.length; i++) {
                for (let j = i + 1; j < planets.length; j++) {
                    const a = planets[i]!;
                    const b = planets[j]!;
                    const { dist } = wrappedDelta(a.x, a.y, b.x, b.y, width, height);
                    expect(dist).toBeGreaterThanOrEqual(a.radius + b.radius + minGap);
                }
            }
        }
    });

    it('keeps planets separated by surface gap', () => {
        const rng = new RandomNumberGenerator('planet-gap-test');
        const width = 6000;
        const height = 5000;
        const planets = generatePlanets(6, width, height, rng);
        const minGap =
            SPACE_WAR_CONSTANTS.PLANET_MIN_SEPARATION - SPACE_WAR_CONSTANTS.PLANET_RADIUS * 2;

        for (let i = 0; i < planets.length; i++) {
            for (let j = i + 1; j < planets.length; j++) {
                const a = planets[i]!;
                const b = planets[j]!;
                const { dist } = wrappedDelta(a.x, a.y, b.x, b.y, width, height);
                expect(dist).toBeGreaterThanOrEqual(a.radius + b.radius + minGap);
            }
        }
    });
});
