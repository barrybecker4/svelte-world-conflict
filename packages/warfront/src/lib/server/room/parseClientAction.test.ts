import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { MAX_ACTION_ENTITY_IDS, parseClientAction } from '#lib/server/room/parseClientAction.js';

function moveCommand(unitIds: string[]) {
    return {
        type: 'command',
        slotIndex: 0,
        unitIds,
        order: { kind: 'move', x: 100, y: 200 },
        queue: false
    };
}

describe('parseClientAction', () => {
    it('ties entity-id limit to configurable unit-cap max', () => {
        expect(MAX_ACTION_ENTITY_IDS).toBe(WARFRONT_CONSTANTS.CONFIG.UNIT_CAP.max);
    });

    it('accepts a move with unitIds up to the unit-cap max', () => {
        const unitIds = Array.from({ length: MAX_ACTION_ENTITY_IDS }, (_, i) => `u${i}`);
        const parsed = parseClientAction(moveCommand(unitIds));
        expect(parsed).toMatchObject({ type: 'command', unitIds });
        expect(parsed && parsed.type === 'command' ? parsed.unitIds : []).toHaveLength(MAX_ACTION_ENTITY_IDS);
    });

    it('rejects a move with more unitIds than the unit-cap max', () => {
        const unitIds = Array.from({ length: MAX_ACTION_ENTITY_IDS + 1 }, (_, i) => `u${i}`);
        expect(parseClientAction(moveCommand(unitIds))).toBeNull();
    });

    it('still accepts a normal small move', () => {
        const parsed = parseClientAction(moveCommand(['a', 'b', 'c']));
        expect(parsed).toEqual({
            type: 'command',
            slotIndex: 0,
            unitIds: ['a', 'b', 'c'],
            order: { kind: 'move', x: 100, y: 200, targetId: undefined },
            queue: false
        });
    });

    it('accepts demolish with unit and structure id lists', () => {
        const parsed = parseClientAction({
            type: 'demolish',
            slotIndex: 0,
            unitIds: ['u1'],
            structureIds: ['s1', 's2']
        });
        expect(parsed).toEqual({
            type: 'demolish',
            slotIndex: 0,
            unitIds: ['u1'],
            structureIds: ['s1', 's2']
        });
    });

    it('rejects demolish without structureIds', () => {
        expect(
            parseClientAction({
                type: 'demolish',
                slotIndex: 0,
                unitIds: ['u1']
            })
        ).toBeNull();
    });
});
