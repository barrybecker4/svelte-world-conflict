import { describe, expect, it } from 'vitest';
import {
    mixBoardColor,
    getUnownedBannerColor,
    getOwnedBannerColor,
    getSpaceTypeColor
} from '../boardLayoutUtils';

describe('boardLayoutUtils color helpers', () => {
    it('mixBoardColor returns a color-mix expression', () => {
        expect(mixBoardColor('#ff0000', '#ffffff', 0.7)).toBe(
            'color-mix(in srgb, #ff0000 70%, #ffffff 30%)'
        );
    });

    it('getUnownedBannerColor darkens toward black', () => {
        expect(getUnownedBannerColor('#8b4513')).toContain('#8b4513 88%');
        expect(getUnownedBannerColor('#8b4513')).toContain('#000000 12%');
    });

    it('getOwnedBannerColor brightens toward white', () => {
        expect(getOwnedBannerColor('#8b4513')).toContain('#8b4513 78%');
        expect(getOwnedBannerColor('#8b4513')).toContain('#ffffff 22%');
    });

    it('getSpaceTypeColor mutes special spaces but not spaceport/property', () => {
        expect(getSpaceTypeColor('utility')).toContain('color-mix');
        expect(getSpaceTypeColor('spaceport')).toBe('#f1f5f9');
        expect(getSpaceTypeColor('property')).toBe('#60a5fa');
    });
});
