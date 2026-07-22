import { describe, expect, it } from 'vitest';
import { createBuildShipsPreviewSource, projectBuildShips } from './buildShipsPreview';

describe('projectBuildShips', () => {
    it('projects ships and resources for an affordable build', () => {
        expect(projectBuildShips(0, 20, 2, 10)).toEqual({
            shipsBefore: 0,
            shipsAfter: 2,
            resourcesBefore: 20,
            resourcesAfter: 0,
            totalCost: 20
        });
    });

    it('projects a negative resourcesAfter when the selected build is unaffordable', () => {
        expect(projectBuildShips(3, 2, 1, 10)).toEqual({
            shipsBefore: 3,
            shipsAfter: 4,
            resourcesBefore: 2,
            resourcesAfter: -8,
            totalCost: 10
        });
    });
});

describe('createBuildShipsPreviewSource', () => {
    it('without freeze, post-build sync double-applies and shows nonsense numbers', () => {
        const source = createBuildShipsPreviewSource({ ships: 0, resources: 20 });
        source.sync({ ships: 2, resources: 0 });

        const preview = projectBuildShips(source.ships, source.resources, 2, 10);

        expect(preview).toEqual({
            shipsBefore: 2,
            shipsAfter: 4,
            resourcesBefore: 0,
            resourcesAfter: -20,
            totalCost: 20
        });
    });

    it('after freeze, ignores live post-build state so the dialog keeps the confirmed preview', () => {
        const source = createBuildShipsPreviewSource({ ships: 0, resources: 20 });
        const confirmed = projectBuildShips(source.ships, source.resources, 2, 10);

        source.freeze();
        source.sync({ ships: 2, resources: 0 });

        expect(projectBuildShips(source.ships, source.resources, 2, 10)).toEqual(confirmed);
        expect(confirmed.resourcesAfter).toBe(0);
        expect(confirmed.shipsAfter).toBe(2);
    });
});
