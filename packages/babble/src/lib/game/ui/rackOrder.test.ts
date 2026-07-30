import { describe, expect, it } from 'vitest';
import type { Tile } from '../types';
import {
    mergeRackOrder,
    moveTileInOrder,
    orderTiles,
    reorderVisibleTiles
} from './rackOrder';

function tile(id: string, letter = 'A'): Tile {
    return { id, letter };
}

describe('mergeRackOrder', () => {
    it('keeps prior order and appends new tiles', () => {
        const rack = [tile('b'), tile('a'), tile('c')];
        expect(mergeRackOrder(['a', 'b'], rack)).toEqual(['a', 'b', 'c']);
    });

    it('drops ids no longer on the rack', () => {
        expect(mergeRackOrder(['a', 'gone', 'b'], [tile('b'), tile('a')])).toEqual(['a', 'b']);
    });
});

describe('orderTiles', () => {
    it('orders by id list', () => {
        const rack = [tile('b', 'B'), tile('a', 'A')];
        expect(orderTiles(rack, ['a', 'b']).map(t => t.id)).toEqual(['a', 'b']);
    });
});

describe('moveTileInOrder', () => {
    it('moves a tile before another', () => {
        expect(moveTileInOrder(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    });

    it('moves a tile to the end when beforeId is null', () => {
        expect(moveTileInOrder(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
    });
});

describe('reorderVisibleTiles', () => {
    it('reorders only visible tiles and leaves hidden ids in place', () => {
        // b is drafted/hidden; move d before a among visible [a,c,d]
        const full = ['a', 'b', 'c', 'd'];
        const visible = ['a', 'c', 'd'];
        expect(reorderVisibleTiles(full, visible, 'd', 'a')).toEqual(['d', 'b', 'a', 'c']);
    });

    it('ignores moves involving hidden tiles', () => {
        const full = ['a', 'b', 'c'];
        expect(reorderVisibleTiles(full, ['a', 'c'], 'b', 'a')).toEqual(full);
    });
});
