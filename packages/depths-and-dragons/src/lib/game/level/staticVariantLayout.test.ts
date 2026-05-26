import { describe, expect, it } from 'vitest';
import { deriveVariantPositions } from './staticVariantLayout';

describe('deriveVariantPositions', () => {
    const base = {
        'entry-chamber': { x: 0, y: 0 },
        'kobold-lair': { x: 1, y: 0 }
    };

    it('produces distinct layouts per variant letter', () => {
        const layouts = ['b', 'c', 'd'].map((id) => {
            const pos = deriveVariantPositions(base, id);
            return Object.entries(pos)
                .map(([roomId, p]) => `${roomId}@${p.x},${p.y}`)
                .sort()
                .join(';');
        });
        expect(new Set(layouts).size).toBe(3);
    });
});
