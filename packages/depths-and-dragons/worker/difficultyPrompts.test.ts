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
        expect(block).toContain('bruises and knocked-down stumbles');
        expect(block).toContain('hands behind back');
        const beatPlan = formatDifficultyBeatPlanBlock('medium');
        expect(beatPlan).toContain('jump off a bridge');
        expect(beatPlan).toContain('1d6" for moderate falls');
        expect(beatPlan).toContain('When 3+ monsters are active');
        expect(beatPlan).toContain('COMBAT (Medium)');
        expect(beatPlan).toContain('PLAYER CONSTRAINTS');
        expect(formatDifficultyBookkeepingBlock('medium')).toContain('hp.current delta');
    });

    it('includes hard lethality rules', () => {
        expect(formatDifficultyNarrativeBlock('hard')).toContain('lethal');
        expect(formatDifficultyBeatPlanBlock('hard')).toContain('modifier +2');
        expect(formatDifficultyBeatPlanBlock('hard')).toContain('taking hits');
        expect(formatDifficultyBookkeepingBlock('hard')).toContain('scenarioFailed');
        expect(formatDifficultyBookkeepingSchemaHint('hard')).toContain('tpk');
    });

    it('includes easy combat roll planning when monsters share the room', () => {
        expect(formatDifficultyBeatPlanBlock('easy')).toContain('enemy attack roll');
        expect(formatDifficultyBookkeepingBlock('easy')).toContain('hp.current delta');
        expect(formatDifficultyBookkeepingSchemaHint('easy')).toContain('hp.current');
    });
});
