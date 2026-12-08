import { describe, expect, it } from 'vitest';
import { authPath, merkleRoot, verifyAuthPath } from './tree';

describe('Merkle tree', () => {
    it('builds a root and verifies auth paths for 8 leaves', () => {
        const bits = 8;
        const leaves = [1, 2, 3, 4, 5, 6, 7, 8];
        const root = merkleRoot(bits, leaves);
        for (let leafIndex = 0; leafIndex < leaves.length; leafIndex++) {
            const path = authPath(bits, leaves, leafIndex);
            expect(path).toHaveLength(3);
            expect(verifyAuthPath(bits, leaves[leafIndex]!, leafIndex, path, root)).toBe(true);
        }
    });

    it('rejects a tampered leaf', () => {
        const bits = 8;
        const leaves = [10, 20, 30, 40, 50, 60, 70, 80];
        const root = merkleRoot(bits, leaves);
        const path = authPath(bits, leaves, 2);
        expect(verifyAuthPath(bits, 999, 2, path, root)).toBe(false);
    });
});
