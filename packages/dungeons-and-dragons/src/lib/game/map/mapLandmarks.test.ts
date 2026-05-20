import { describe, it, expect } from 'vitest';
import { createExplorationMap, applyMapUpdate } from './explorationMap';
import { TILE_FLOOR, TILE_VOID, getTile } from './explorationMapGrid';
import { inferLandmarksFromText } from './mapLandmarks';
import { inferMapUpdate } from './inferMapUpdate';

describe('mapLandmarks', () => {
    it('infers ravine and tree from narrative', () => {
        expect(
            inferLandmarksFromText('A ravine runs north to south through the cracked floor.')
        ).toEqual(expect.arrayContaining([{ kind: 'ravine', orientation: 'ns' }]));
        expect(
            inferLandmarksFromText('The chamber is dominated by a massive, twisted tree.')
        ).toEqual([{ kind: 'tree' }]);
    });

    it('carves ravine void tiles into the room grid', () => {
        const map = createExplorationMap([0], { id: 'ravine-room', label: 'Ravine Room', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            {
                landmarks: [{ locationId: 'ravine-room', kind: 'ravine', orientation: 'ns' }]
            },
            [0]
        );
        const region = map.regions!['ravine-room']!;
        const cx = Math.floor(region.x + region.w / 2);
        const cy = Math.floor(region.y + region.h / 2);
        expect(getTile(map.grid!, cx, cy)).toBe(TILE_VOID);
        expect(getTile(map.grid!, cx, region.y + 1)).toBe(TILE_VOID);
        expect(getTile(map.grid!, region.x + 1, region.y + 1)).toBe(TILE_FLOOR);
    });

    it('adds landmarks when bookkeeping omits them', () => {
        const map = createExplorationMap([0], { id: 'grove', label: 'Grove', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative:
                'Roots coil underfoot in a wide grotto dominated by a massive, twisted tree whose branches blot out the light.',
            eventTexts: [],
            witnessingSlots: [0]
        });
        expect(update.landmarks?.some((l) => l.kind === 'tree' && l.locationId === 'grove')).toBe(true);
    });
});
