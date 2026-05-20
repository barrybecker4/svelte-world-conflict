import { describe, it, expect } from 'vitest';
import {
    appearanceForPortraitSlug,
    appearanceForSheet,
    pcVisualEntityId
} from './characterPortraitAppearance';

describe('characterPortraitAppearance', () => {
    it('pcVisualEntityId uses slot', () => {
        expect(pcVisualEntityId(2)).toBe('pc-2');
    });

    it('appearanceForPortraitSlug describes fixed portrait look', () => {
        const text = appearanceForPortraitSlug('dwarf-fighter-male');
        expect(text).toContain('Male');
        expect(text).toContain('dwarf');
        expect(text).toContain('fighter');
        expect(text).toContain('portrait');
    });

    it('appearanceForSheet uses race class gender slug', () => {
        const text = appearanceForSheet('Dwarf', 'Fighter', 'Male');
        expect(text).toContain('dwarf');
        expect(text).toContain('fighter');
    });
});
