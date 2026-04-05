import { describe, expect, it } from 'vitest';
import { targetViewAfterLeavingConfigure } from '../homePageNavigation';

describe('targetViewAfterLeavingConfigure', () => {
    it('returns lobby when previous view was lobby', () => {
        expect(targetViewAfterLeavingConfigure('lobby')).toBe('lobby');
    });

    it('returns home when previous view was home', () => {
        expect(targetViewAfterLeavingConfigure('home')).toBe('home');
    });

    it('returns home when previous view was configure', () => {
        expect(targetViewAfterLeavingConfigure('configure')).toBe('home');
    });
});
