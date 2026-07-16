import { describe, expect, it } from 'vitest';
import {
    layoutFromPartition,
    partitionDiffersFromGroup,
    isPassiveSplitGroupAction,
    splitPlanHasDistinctGroupTasks,
    splitPlanHasGeographicDivergence,
    splitPlanIsSoloTaskWithWaitingAllies
} from './partyLayoutFromText';
import type { CharacterSheet } from '../types';

describe('partyLayoutFromText partition helpers', () => {
    it('layoutFromPartition assigns distinct thread ids per group', () => {
        const layout = layoutFromPartition([0, 1], [[0], [1]]);
        expect(layout.groups).toHaveLength(2);
        expect(layout.groups[0]!.threadId).not.toBe(layout.groups[1]!.threadId);
    });

    it('partitionDiffersFromGroup is true for a real split', () => {
        expect(partitionDiffersFromGroup([0, 1], [[0], [1]])).toBe(true);
    });

    it('partitionDiffersFromGroup is false for a single group covering everyone', () => {
        expect(partitionDiffersFromGroup([0, 1], [[0, 1]])).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks rejects duplicate cooperative combat', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bar' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'fight the skeletons' },
                { sheetIds: ['1'], actionText: 'fight the skeletons' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks rejects per-PC paraphrase of same fight', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bar' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Bar fights the skeletons' },
                { sheetIds: ['1'], actionText: 'Withers fights the skeletons' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks rejects elaborated vs short combat paraphrase', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bar' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Fight the orcs until they are defeated' },
                { sheetIds: ['1'], actionText: 'Fight the orcs' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks rejects attack vs fight same target', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bar' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'attack the orcs' },
                { sheetIds: ['1'], actionText: 'fight the orcs' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks rejects stab vs attack same target', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Druidica' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Bar' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Druidica stabs the wolves' },
                { sheetIds: ['1'], actionText: 'Bar attacks the wolves' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks rejects arrows vs fire breath on pronoun target', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bari' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Fifi' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'shoot the goblins with arrows' },
                { sheetIds: ['1'], actionText: 'breath fire on them' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(false);
    });

    it('splitPlanHasDistinctGroupTasks accepts divergent directions', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bar' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Bar goes east' },
                { sheetIds: ['1'], actionText: 'Withers goes west' }
            ]
        };
        expect(splitPlanHasDistinctGroupTasks(split, sheets)).toBe(true);
    });

    it('isPassiveSplitGroupAction detects wait nearby', () => {
        expect(isPassiveSplitGroupAction('wait at the stall')).toBe(true);
        expect(isPassiveSplitGroupAction('remains in current room')).toBe(true);
        expect(isPassiveSplitGroupAction('stays put')).toBe(true);
        expect(isPassiveSplitGroupAction('buy bread for the party')).toBe(false);
    });

    it('splitPlanIsSoloTaskWithWaitingAllies rejects shop split with waiting allies', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bari' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                {
                    sheetIds: ['0'],
                    actionText: 'Buy bread for each of us, then ask about local trouble'
                },
                { sheetIds: ['1'], actionText: 'wait at the stall' }
            ]
        };
        expect(splitPlanIsSoloTaskWithWaitingAllies(split, sheets)).toBe(true);
    });

    it('splitPlanHasGeographicDivergence detects east vs west', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Bar' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Withers' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Bar goes east' },
                { sheetIds: ['1'], actionText: 'Withers goes west' }
            ]
        };
        expect(splitPlanHasGeographicDivergence(split, sheets)).toBe(true);
    });

    it('allows one-sided departure while allies remain behind', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Barry' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Ricky Boy' } as CharacterSheet,
            '2': { ownerSlot: 2, name: 'Carolin' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Barry travels west and leaves the others behind' },
                { sheetIds: ['1', '2'], actionText: 'remain in current room' }
            ]
        };
        expect(splitPlanIsSoloTaskWithWaitingAllies(split, sheets)).toBe(false);
        expect(splitPlanHasGeographicDivergence(split, sheets)).toBe(true);
    });

    it('still treats lockpick with waiting allies as a non-split solo task', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Barry' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Ricky Boy' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'pick the lock on the sealed doors' },
                { sheetIds: ['1'], actionText: 'wait nearby' }
            ]
        };
        expect(splitPlanIsSoloTaskWithWaitingAllies(split, sheets)).toBe(true);
        expect(splitPlanHasGeographicDivergence(split, sheets)).toBe(false);
    });

    it('allows one-sided departure through a door without a compass word', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': { ownerSlot: 0, name: 'Fifi' } as CharacterSheet,
            '1': { ownerSlot: 1, name: 'Bar' } as CharacterSheet
        };
        const split = {
            groups: [
                { sheetIds: ['0'], actionText: 'Fifi goes through the door into the corridor' },
                { sheetIds: ['1'], actionText: 'Bar remains in current room' }
            ]
        };
        expect(splitPlanIsSoloTaskWithWaitingAllies(split, sheets)).toBe(false);
        expect(splitPlanHasGeographicDivergence(split, sheets)).toBe(true);
    });
});
