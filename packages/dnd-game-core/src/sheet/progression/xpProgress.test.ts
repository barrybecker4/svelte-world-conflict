import { describe, expect, it } from 'vitest';
import {
    nearLevelUpStartingXp,
    xpProgressTooltip,
    xpRemainingToNextLevel,
    xpThresholdForLevel,
    xpToReachLevel
} from './xpProgress';

describe('xpProgress', () => {
    it('returns SRD thresholds by level', () => {
        expect(xpThresholdForLevel(1)).toBe(0);
        expect(xpThresholdForLevel(2)).toBe(300);
        expect(xpThresholdForLevel(20)).toBe(355000);
    });

    it('clamps level for threshold lookup', () => {
        expect(xpThresholdForLevel(0)).toBe(0);
        expect(xpThresholdForLevel(99)).toBe(355000);
    });

    it('computes XP to next level', () => {
        expect(xpToReachLevel(1)).toBe(300);
        expect(xpToReachLevel(19)).toBe(355000);
        expect(xpToReachLevel(20)).toBeNull();
    });

    it('computes remaining XP', () => {
        expect(xpRemainingToNextLevel(150, 1)).toBe(150);
        expect(xpRemainingToNextLevel(300, 1)).toBe(0);
        expect(xpRemainingToNextLevel(500000, 20)).toBeNull();
    });

    it('returns starting XP one below next level threshold', () => {
        expect(nearLevelUpStartingXp(1)).toBe(299);
        expect(nearLevelUpStartingXp(2)).toBe(899);
    });

    it('builds progress tooltip', () => {
        expect(xpProgressTooltip(150, 1)).toContain('150 more XP');
        expect(xpProgressTooltip(300, 1)).toContain('level 2');
        expect(xpProgressTooltip(355000, 20)).toContain('Maximum level');
    });
});
