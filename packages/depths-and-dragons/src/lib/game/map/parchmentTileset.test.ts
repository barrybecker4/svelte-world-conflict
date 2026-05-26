import { describe, expect, it } from 'vitest';
import {
    PARCHMENT_SOURCE_TILE_PX,
    PARCHMENT_TILESET_COLS,
    ParchmentSprite,
    pickDungeonFloorSprite,
    pickOutdoorFloorSprite,
    spriteSourceRect
} from './parchmentTileset';

describe('spriteSourceRect', () => {
    it('maps sprite index to sheet coordinates', () => {
        expect(spriteSourceRect(ParchmentSprite.Fog)).toEqual({
            sx: PARCHMENT_SOURCE_TILE_PX,
            sy: 0,
            sw: PARCHMENT_SOURCE_TILE_PX,
            sh: PARCHMENT_SOURCE_TILE_PX
        });
        expect(spriteSourceRect(ParchmentSprite.FloorOutdoor)).toEqual({
            sx: 0,
            sy: PARCHMENT_SOURCE_TILE_PX,
            sw: PARCHMENT_SOURCE_TILE_PX,
            sh: PARCHMENT_SOURCE_TILE_PX
        });
        expect(spriteSourceRect(ParchmentSprite.PropTree)).toEqual({
            sx: 2 * PARCHMENT_SOURCE_TILE_PX,
            sy: 2 * PARCHMENT_SOURCE_TILE_PX,
            sw: PARCHMENT_SOURCE_TILE_PX,
            sh: PARCHMENT_SOURCE_TILE_PX
        });
    });

    it('keeps sprites within sheet bounds', () => {
        const maxIndex = PARCHMENT_TILESET_COLS * 3 - 1;
        const { sx, sy, sw, sh } = spriteSourceRect(maxIndex);
        expect(sx + sw).toBeLessThanOrEqual(PARCHMENT_TILESET_COLS * PARCHMENT_SOURCE_TILE_PX);
        expect(sy + sh).toBeLessThanOrEqual(3 * PARCHMENT_SOURCE_TILE_PX);
    });
});

describe('floor sprite picks', () => {
    it('alternates dungeon floor variants by parity', () => {
        expect(pickDungeonFloorSprite(0, 0)).toBe(ParchmentSprite.FloorDungeon);
        expect(pickDungeonFloorSprite(1, 0)).toBe(ParchmentSprite.FloorDungeonAlt);
    });

    it('picks outdoor scorched patches from seed', () => {
        let scorched = 0;
        for (let i = 0; i < 200; i++) {
            if (pickOutdoorFloorSprite(99, i, i) === ParchmentSprite.FloorOutdoorScorched) {
                scorched++;
            }
        }
        expect(scorched).toBeGreaterThan(0);
    });
});
