import { describe, expect, it } from 'vitest';
import { createExplorationMapFromBlueprint, createInitialRevealState } from '../blueprintToMap';
import { loadStaticBlueprint } from '../generation/mapBank';
import { generateProceduralBlueprint } from '../generation/proceduralBlueprint';
import { requireLevelConstraints } from '../constraints/levelConstraints';
import { regionCenter } from '../../map/grid/gridCore';

describe('authored blueprintToMap', () => {
    it('places collapsed-courtyard north of ravine-stairs on tile grid', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = loadStaticBlueprint('sunless-citadel', 'ravine_approach', 'a');
        const reveal = createInitialRevealState('ravine-stairs', [0], blueprint.entities);
        reveal.revealedRoomIds = ['ravine-stairs', 'collapsed-courtyard'];
        reveal.revealedBySlot['0'] = ['ravine-stairs', 'collapsed-courtyard'];
        const map = createExplorationMapFromBlueprint(blueprint, constraints, reveal, [0]);
        const stairs = map.regions!['ravine-stairs']!;
        const collapsed = map.regions!['collapsed-courtyard']!;
        expect(collapsed.y + collapsed.h).toBeLessThanOrEqual(stairs.y);
    });
});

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
