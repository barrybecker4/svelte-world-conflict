import { describe, expect, it } from 'vitest';
import { wallsCoveringEdge } from './paths';

describe('wallsCoveringEdge', () => {
    it('maps an east edge to vertical wall slots', () => {
        const walls = wallsCoveringEdge('e:5:3');
        expect(walls).toEqual([
            { orientation: 'vertical', r: 5, c: 3 },
            { orientation: 'vertical', r: 4, c: 3 }
        ]);
    });

    it('maps a south edge to horizontal wall slots', () => {
        const walls = wallsCoveringEdge('s:2:4');
        expect(walls).toEqual([
            { orientation: 'horizontal', r: 2, c: 4 },
            { orientation: 'horizontal', r: 2, c: 3 }
        ]);
    });
});
