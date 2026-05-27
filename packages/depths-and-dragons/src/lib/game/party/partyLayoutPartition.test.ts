import { describe, expect, it } from 'vitest';
import { layoutFromPartition, partitionDiffersFromGroup } from './partyLayoutFromText';

describe('partyLayoutFromText partition helpers', () => {
    it('layoutFromPartition assigns distinct thread ids per group', () => {
        const layout = layoutFromPartition([0, 1], [[0], [1]]);
        expect(layout.groups).toHaveLength(2);
        expect(layout.groups[0]!.threadId).not.toBe(layout.groups[1]!.threadId);
    });

    it('partitionDiffersFromGroup is true for a real split', () => {
        expect(partitionDiffersFromGroup([0, 1], [[0], [1]])).toBe(true);
    });

    it('partitionDiffersFromGroup is false for a single group covering everyone', () => {
        expect(partitionDiffersFromGroup([0, 1], [[0, 1]])).toBe(false);
    });
});
