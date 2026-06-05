import { describe, expect, it } from 'vitest';
import { bakeAuthoredTileGrid, createExplorationMapFromBlueprint, createInitialRevealState } from '../blueprintToMap';
import { loadStaticBlueprint } from '../generation/mapBank';
import { requireLevelConstraints } from '../constraints/levelConstraints';
import { validateAuthoredTileGrid } from './validateAuthoredTileGrid';

describe('authored tile grids', () => {
    it('validates all sunless-citadel variant-a tile data', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        for (const levelId of [
            'town_oakhurst',
            'ravine_approach',
            'citadel_l1',
            'citadel_l2',
            'citadel_l3'
        ]) {
            const blueprint = loadStaticBlueprint('sunless-citadel', levelId, 'a');
            const result = validateAuthoredTileGrid(
                blueprint,
                constraints,
                blueprint.authoredTileGrid!
            );
            expect(result.ok, result.issues.map((i) => i.message).join('; ')).toBe(true);
        }
    });

    it('uses authored tiles instead of re-carving rooms', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = loadStaticBlueprint('sunless-citadel', 'ravine_approach', 'a');
        const reveal = createInitialRevealState('ravine-stairs', [0], blueprint.entities);
        const map = createExplorationMapFromBlueprint(blueprint, constraints, reveal, [0]);
        expect(map.grid?.tiles).toEqual(blueprint.authoredTileGrid!.tiles);
        expect(map.regions).toEqual(blueprint.authoredTileGrid!.regions);
    });

    it('bake matches stored grid for ravine when layout unchanged', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = loadStaticBlueprint('sunless-citadel', 'ravine_approach', 'a');
        const { authoredTileGrid: stored, ...withoutTiles } = blueprint;
        const baked = bakeAuthoredTileGrid(withoutTiles, constraints);
        expect(baked.width).toBe(stored!.width);
        expect(baked.height).toBe(stored!.height);
        expect(baked.regions).toEqual(stored!.regions);
    });
});
