import { describe, expect, it } from 'vitest';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { applyXpAndLevelUps } from './autoXpAward';
import { applyHpRollPreview, applyLevelUpStepCommit, LevelUpCommitError } from './levelUpCommit';
import {
    buildLevelUpSteps,
    enqueuePendingLevelUp,
    hasIncompletePendingLevelUp,
    reconcilePendingLevelUps
} from './pendingLevelUp';
import { applySheetDelta } from '../apply/applySheetDelta';

describe('pendingLevelUp', () => {
    it('builds hp-only steps for fighter level 2', () => {
        expect(buildLevelUpSteps('Fighter', 2)).toEqual(['hp']);
    });

    it('includes spell step for wizard level 2', () => {
        expect(buildLevelUpSteps('Wizard', 2)).toEqual(['hp', 'spell']);
    });

    it('includes asi at level 4', () => {
        expect(buildLevelUpSteps('Fighter', 4)).toEqual(['hp', 'asi']);
    });

    it('enqueues pending level-up without changing sheet level', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        const enqueued = enqueuePendingLevelUp(game, '0');
        expect(enqueued).not.toBeNull();
        expect(game.dnd.sheets['0']!.level).toBe(1);
        expect(game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
        expect(hasIncompletePendingLevelUp(game, '0')).toBe(true);
    });

    it('enqueues only the next level when XP spans multiple thresholds', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 1000;
        const enqueued = enqueuePendingLevelUp(game, '0');
        expect(enqueued?.pending.targetLevel).toBe(2);
        expect(game.dnd.sheets['0']!.level).toBe(1);
    });
});

describe('reconcilePendingLevelUps', () => {
    it('clears pending when sheet level already reached target before hp step', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        enqueuePendingLevelUp(game, '0');
        game.dnd.sheets['0']!.level = 2;

        expect(reconcilePendingLevelUps(game)).toBe(true);
        expect(game.dnd.pendingLevelUps?.['0']).toBeUndefined();
        expect(hasIncompletePendingLevelUp(game, '0')).toBe(false);
    });

    it('keeps wizard spell step after hp raised level to target', () => {
        const game = ravineGame();
        const sheet = game.dnd.sheets['0']!;
        sheet.class = 'Wizard';
        sheet.xp = 300;
        enqueuePendingLevelUp(game, '0');
        applyLevelUpStepCommit(game, '0', 'hp', { mode: 'average' });

        expect(reconcilePendingLevelUps(game)).toBe(false);
        expect(hasIncompletePendingLevelUp(game, '0')).toBe(true);
    });
});

describe('applyLevelUpStepCommit', () => {
    it('allows one HP roll preview per level-up step', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        enqueuePendingLevelUp(game, '0');

        const rollTotal = applyHpRollPreview(game, '0', () => 0.99);
        expect(rollTotal).toBeGreaterThan(0);
        expect(game.dnd.pendingLevelUps?.['0']?.hpRollPreview).toBe(rollTotal);
        expect(() => applyHpRollPreview(game, '0')).toThrow(LevelUpCommitError);
    });

    it('rejects average after rolling for HP', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        enqueuePendingLevelUp(game, '0');
        const rollTotal = applyHpRollPreview(game, '0', () => 0.5);

        expect(() => applyLevelUpStepCommit(game, '0', 'hp', { mode: 'average' })).toThrow(
            LevelUpCommitError
        );
        applyLevelUpStepCommit(game, '0', 'hp', { mode: 'roll', rollTotal });
        expect(game.dnd.sheets['0']!.level).toBe(2);
    });

    it('rejects roll commit without preview or with wrong total', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        enqueuePendingLevelUp(game, '0');

        expect(() => applyLevelUpStepCommit(game, '0', 'hp', { mode: 'roll', rollTotal: 99 })).toThrow(
            LevelUpCommitError
        );

        const rollTotal = applyHpRollPreview(game, '0', () => 0.5);
        expect(() => applyLevelUpStepCommit(game, '0', 'hp', { mode: 'roll', rollTotal: rollTotal + 1 })).toThrow(
            LevelUpCommitError
        );
    });

    it('applies hp average and completes fighter level 2 ceremony', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        enqueuePendingLevelUp(game, '0');
        const beforeMax = game.dnd.sheets['0']!.hp.max;

        const result = applyLevelUpStepCommit(game, '0', 'hp', { mode: 'average' });

        expect(result.completed).toBe(true);
        expect(game.dnd.sheets['0']!.level).toBe(2);
        expect(game.dnd.sheets['0']!.hp.max).toBeGreaterThan(beforeMax);
        expect(hasIncompletePendingLevelUp(game, '0')).toBe(false);
        expect(result.deltas[0]?.hpGainMode).toBe('average');
    });

    it('runs wizard hp then spell steps', () => {
        const game = ravineGame();
        const sheet = game.dnd.sheets['0']!;
        sheet.class = 'Wizard';
        sheet.xp = 300;
        sheet.spells = [];
        sheet.spellSlots = { byLevel: { '1': { max: 2, used: 0 } } };
        enqueuePendingLevelUp(game, '0');

        applyLevelUpStepCommit(game, '0', 'hp', { mode: 'average' });
        expect(hasIncompletePendingLevelUp(game, '0')).toBe(true);

        const spellResult = applyLevelUpStepCommit(game, '0', 'spell', {
            spells: [{ id: 'shield', name: 'Shield', level: 1 }]
        });
        expect(spellResult.completed).toBe(true);
        expect(game.dnd.sheets['0']!.spells.some((s) => s.id === 'shield')).toBe(true);
    });
});

describe('applySheetDelta abilityAdd', () => {
    it('increases abilities capped at 20', () => {
        const game = ravineGame();
        const sheet = game.dnd.sheets['0']!;
        sheet.abilities.STR = 14;
        const next = applySheetDelta(sheet, { sheetId: '0', abilityAdd: { STR: 2 } });
        expect(next.abilities.STR).toBe(16);
    });
});

describe('applyXpAndLevelUps defers mechanical level', () => {
    it('creates pending instead of leveling immediately', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 250;
        const { levelUps } = applyXpAndLevelUps(game, [
            { sheetId: '0', xpAdd: 50, reason: 'combat', awardKey: 'monster:test' }
        ]);
        expect(levelUps).toHaveLength(1);
        expect(game.dnd.sheets['0']!.level).toBe(1);
        expect(game.dnd.pendingLevelUps?.['0']).toBeDefined();
    });
});
