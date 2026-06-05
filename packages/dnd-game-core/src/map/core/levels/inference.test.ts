import { describe, expect, it } from 'vitest';
import { createExplorationMap, applyMapUpdate } from '../../explorationMap';
import { locationMapLevel } from './mapLevels';

describe('inferLevelForDiscover levelDelta', () => {
    function ravineMap() {
        return createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            'opening'
        )!;
    }

    it('levelDelta down from surface parent assigns -1', () => {
        const map = ravineMap();
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'south-chamber',
                        label: 'South Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's',
                        levelDelta: 'down'
                    }
                ]
            },
            [0]
        );
        expect(locationMapLevel(map, 'south-chamber')).toBe(-1);
    });

    it('levelDelta up from dungeon parent returns to surface level', () => {
        const map = ravineMap();
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'south-chamber',
                        label: 'South Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's',
                        levelDelta: 'down'
                    }
                ],
                move: [{ slot: '0', locationId: 'south-chamber' }]
            },
            [0]
        );
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'surface-ledge',
                        label: 'Surface Ledge',
                        connectFrom: 'south-chamber',
                        connectDirection: 'n',
                        appearance: 'outdoor',
                        levelDelta: 'up'
                    }
                ]
            },
            [0]
        );
        expect(locationMapLevel(map, 'surface-ledge')).toBe(0);
    });

    it('levelDelta same keeps parent level', () => {
        const map = ravineMap();
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'east-passage',
                        label: 'East Passage',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'e',
                        appearance: 'outdoor',
                        levelDelta: 'same'
                    }
                ]
            },
            [0]
        );
        expect(locationMapLevel(map, 'east-passage')).toBe(0);
    });
});
