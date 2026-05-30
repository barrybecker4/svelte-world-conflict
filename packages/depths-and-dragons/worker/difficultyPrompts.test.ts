import { describe, it, expect } from 'vitest';
import {
    formatDifficultyBeatPlanBlock,
    formatDifficultyBookkeepingBlock,
    formatDifficultyBookkeepingSchemaHint,
    formatDifficultyNarrativeBlock
} from './difficultyPrompts';

describe('difficultyPrompts', () => {
    it('includes easy narrative survival guidance', () => {
        expect(formatDifficultyNarrativeBlock('easy')).toContain('DIFFICULTY (Easy)');
        expect(formatDifficultyNarrativeBlock('easy')).toContain('Do not gratuitously kill PCs');
    });

    it('includes medium hazard and no soft-landing rules', () => {
        const block = formatDifficultyNarrativeBlock('medium');
        expect(block).toContain('DIFFICULTY (Medium)');
        expect(block).toContain('no miraculous ledges');
        expect(formatDifficultyBeatPlanBlock('medium')).toContain('jump off a bridge');
        expect(formatDifficultyBookkeepingBlock('medium')).toContain('hp.current delta');
    });

    it('includes hard lethality rules', () => {
        expect(formatDifficultyNarrativeBlock('hard')).toContain('lethal');
        expect(formatDifficultyBeatPlanBlock('hard')).toContain('modifier +2');
        expect(formatDifficultyBookkeepingBlock('hard')).toContain('scenarioFailed');
        expect(formatDifficultyBookkeepingSchemaHint('hard')).toContain('tpk');
    });

    it('returns empty beat plan block for easy', () => {
        expect(formatDifficultyBeatPlanBlock('easy')).toBe('');
    });
});
