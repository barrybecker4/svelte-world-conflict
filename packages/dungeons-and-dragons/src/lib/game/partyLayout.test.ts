import { describe, it, expect } from 'vitest';
import {
    createUnifiedPartyLayout,
    splitGroup,
    mergeGroups,
    mergeAllGroups,
    validatePartyLayout,
    PartyLayoutError
} from './partyLayout';

describe('partyLayout', () => {
    it('starts as one unified group', () => {
        const layout = createUnifiedPartyLayout([0, 1]);
        expect(layout.groups).toHaveLength(1);
        expect(layout.groups[0]!.memberSlots).toEqual([0, 1]);
    });

    it('splits a subset into a new group', () => {
        let layout = createUnifiedPartyLayout([0, 1, 2]);
        layout = splitGroup(layout, 0, [0]);
        expect(layout.groups).toHaveLength(2);
        const solo = layout.groups.find((g) => g.memberSlots.length === 1);
        expect(solo?.memberSlots).toEqual([0]);
        validatePartyLayout(layout, [0, 1, 2]);
    });

    it('can form three groups from repeated splits', () => {
        let layout = createUnifiedPartyLayout([0, 1, 2]);
        layout = splitGroup(layout, 0, [0]);
        layout = splitGroup(layout, 1, [1]);
        expect(layout.groups).toHaveLength(3);
        validatePartyLayout(layout, [0, 1, 2]);
    });

    it('merges two groups while leaving a third split', () => {
        let layout = createUnifiedPartyLayout([0, 1, 2]);
        layout = splitGroup(layout, 0, [0]);
        layout = splitGroup(layout, 1, [1]);
        const group0 = layout.groups.find((g) => g.memberSlots.includes(0))!;
        const group2 = layout.groups.find((g) => g.memberSlots.includes(2))!;
        layout = mergeGroups(layout, 0, group2.id);
        expect(layout.groups).toHaveLength(2);
        const merged = layout.groups.find((g) => g.memberSlots.includes(0));
        expect(merged?.memberSlots.sort()).toEqual([0, 2]);
        expect(merged?.visibleThreadIds).toContain(group0.threadId);
        expect(merged?.visibleThreadIds).toContain(group2.threadId);
        const alone = layout.groups.find((g) => g.memberSlots.includes(1));
        expect(alone?.memberSlots).toEqual([1]);
    });

    it('mergeAll reunites everyone', () => {
        let layout = createUnifiedPartyLayout([0, 1]);
        layout = splitGroup(layout, 0, [0]);
        layout = mergeAllGroups(layout, [0, 1]);
        expect(layout.groups).toHaveLength(1);
        expect(layout.groups[0]!.memberSlots).toEqual([0, 1]);
    });

    it('rejects splitting entire group', () => {
        const layout = createUnifiedPartyLayout([0, 1]);
        expect(() => splitGroup(layout, 0, [0, 1])).toThrow(PartyLayoutError);
    });
});
