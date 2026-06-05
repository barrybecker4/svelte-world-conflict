import { describe, it, expect } from 'vitest';
import type { MapRegion } from '../../types';
import { TILE_FLOOR, TILE_WALL, createEmptyGrid, setTile } from '../explorationMapGrid';
import {
    countSilhouetteTiles,
    hashLocationSeed,
    isInsideRegionSilhouette,
    shouldShowRegionTile,
    silhouetteExcludesRectangleCorners,
    tileInCarvedFootprint
} from './mapRegionSilhouette';

const sampleRegion: MapRegion = { x: 10, y: 10, w: 11, h: 9 };

describe('mapRegionSilhouette', () => {
    it('hashLocationSeed is stable for the same id', () => {
        expect(hashLocationSeed('barrow-approach')).toBe(hashLocationSeed('barrow-approach'));
        expect(hashLocationSeed('barrow-approach')).not.toBe(hashLocationSeed('east-hall'));
    });

    it('outdoor silhouette is deterministic for a location', () => {
        const first = isInsideRegionSilhouette(12, 12, sampleRegion, 'outdoor', 'barrow-approach');
        const second = isInsideRegionSilhouette(12, 12, sampleRegion, 'outdoor', 'barrow-approach');
        expect(first).toBe(second);
    });

    it('non-dungeon silhouettes exclude some rectangle corners', () => {
        for (const appearance of ['outdoor', 'cavern', 'circle'] as const) {
            expect(
                silhouetteExcludesRectangleCorners(sampleRegion, appearance, `${appearance}-test`)
            ).toBe(true);
        }
    });

    it('outdoor silhouette covers fewer tiles than the full rectangle', () => {
        const fullRect = sampleRegion.w * sampleRegion.h;
        const covered = countSilhouetteTiles(sampleRegion, 'outdoor', 'barrow-approach');
        expect(covered).toBeGreaterThan(fullRect * 0.45);
        expect(covered).toBeLessThan(fullRect);
    });

    it('keeps corridor entrance tiles on region edges', () => {
        const region: MapRegion = { x: 20, y: 20, w: 11, h: 9 };
        const midEastX = region.x + region.w - 1;
        const midY = region.y + Math.floor(region.h / 2);
        expect(isInsideRegionSilhouette(midEastX, midY, region, 'outdoor', 'barrow-approach')).toBe(
            true
        );
    });

    it('dungeon appearance uses full rectangle bounds', () => {
        expect(
            isInsideRegionSilhouette(sampleRegion.x, sampleRegion.y, sampleRegion, 'dungeon', 'x')
        ).toBe(true);
        expect(
            isInsideRegionSilhouette(
                sampleRegion.x + sampleRegion.w,
                sampleRegion.y,
                sampleRegion,
                'dungeon',
                'x'
            )
        ).toBe(false);
    });

    it('hides rectangular wall ring tiles outside the organic silhouette', () => {
        const region: MapRegion = { x: 10, y: 10, w: 11, h: 9 };
        const grid = createEmptyGrid();
        for (let ty = region.y; ty < region.y + region.h; ty++) {
            for (let tx = region.x; tx < region.x + region.w; tx++) {
                setTile(grid, tx, ty, TILE_FLOOR);
            }
        }
        for (let tx = region.x - 1; tx <= region.x + region.w; tx++) {
            setTile(grid, tx, region.y - 1, TILE_WALL);
            setTile(grid, tx, region.y + region.h, TILE_WALL);
        }
        for (let ty = region.y; ty < region.y + region.h; ty++) {
            setTile(grid, region.x - 1, ty, TILE_WALL);
            setTile(grid, region.x + region.w, ty, TILE_WALL);
        }

        const cornerWall = { x: region.x - 1, y: region.y - 1 };
        expect(tileInCarvedFootprint(cornerWall.x, cornerWall.y, region, grid)).toBe(true);
        expect(
            shouldShowRegionTile(cornerWall.x, cornerWall.y, grid, region, 'outdoor', 'barrow-approach')
        ).toBe(false);
    });
});
