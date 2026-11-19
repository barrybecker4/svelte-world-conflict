import { describe, expect, it } from 'vitest';
import { computeMilestonePatentSoundDelta } from '../milestonePatentSoundDelta';
import type { Company, GameState } from '#lib/game/types.js';

function companyWithPatents(patents: string[]): Company {
    return {
        techState: { unlockedMilestones: [], unlockedPatents: patents }
    } as unknown as Company;
}

describe('computeMilestonePatentSoundDelta', () => {
    it('does not play when achieved macro milestones length unchanged', () => {
        const prev = { macro: { achievedMilestones: ['a'] } } as GameState;
        const next = { macro: { achievedMilestones: ['a'] } } as GameState;
        const d = computeMilestonePatentSoundDelta(prev, next, null, null, ['a'], [], []);
        expect(d.playMacroMilestoneUnlock).toBe(false);
    });

    it('plays macro milestone when achieved list grows', () => {
        const prev = { macro: { achievedMilestones: ['a'] } } as GameState;
        const next = { macro: { achievedMilestones: ['a', 'b'] } } as GameState;
        const d = computeMilestonePatentSoundDelta(prev, next, null, null, ['a'], [], []);
        expect(d.playMacroMilestoneUnlock).toBe(true);
        expect(d.achievedMilestones).toEqual(['a', 'b']);
    });

    it('does not play patent sound without prevCompany', () => {
        const nextC = companyWithPatents(['p1']);
        const d = computeMilestonePatentSoundDelta(null, null, null, nextC, [], [], []);
        expect(d.playPatentFromTechState).toBe(false);
    });

    it('plays patent when patent list grows', () => {
        const prevC = companyWithPatents(['p1']);
        const nextC = companyWithPatents(['p1', 'p2']);
        const d = computeMilestonePatentSoundDelta(null, null, prevC, nextC, [], [], ['p1']);
        expect(d.playPatentFromTechState).toBe(true);
        expect(d.unlockedPatents).toEqual(['p1', 'p2']);
        expect(d.unlockedMilestones).toEqual([]);
    });

    it('omits tech tracking when company has no techState', () => {
        const d = computeMilestonePatentSoundDelta(null, null, null, {} as unknown as Company, [], [], []);
        expect(d.unlockedPatents).toBeUndefined();
    });
});
