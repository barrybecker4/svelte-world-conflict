import { describe, expect, it } from 'vitest';
import { createExplorationMapFromBlueprint, createInitialRevealState } from './blueprintToMap';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import { requireLevelConstraints } from './levelConstraints';
import { regionCenter } from '../map/explorationMapGrid';

describe('blueprintToMap spacing', () => {
    it('carves a short corridor between frost-arch and orc-war-camp', () => {
        const constraints = requireLevelConstraints('forge-of-fury');
        const blueprint = generateProceduralBlueprint(constraints, 'forge_l1', 'corridor-length', 7);
        const reveal = createInitialRevealState('frost-arch', [0], blueprint.entities);
        reveal.revealedRoomIds = ['frost-arch', 'orc-war-camp'];
        reveal.revealedBySlot['0'] = ['frost-arch', 'orc-war-camp'];

        const map = createExplorationMapFromBlueprint(blueprint, constraints, reveal, [0]);
        const arch = map.regions!['frost-arch']!;
        const camp = map.regions!['orc-war-camp']!;
        const archCenter = regionCenter(arch);
        const campCenter = regionCenter(camp);
        const tileDist =
            Math.abs(archCenter.x - campCenter.x) + Math.abs(archCenter.y - campCenter.y);
        expect(tileDist).toBeLessThan(28);
    });
});
