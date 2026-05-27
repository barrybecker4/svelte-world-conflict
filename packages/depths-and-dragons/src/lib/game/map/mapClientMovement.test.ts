import { describe, expect, it } from 'vitest';
import {
    actionTextForRoomExit,
    movementIntentForLevelTransition,
    movementIntentForRoomExit
} from './mapClientMovement';

describe('mapClientMovement', () => {
    it('builds destination intent for room exit', () => {
        expect(
            movementIntentForRoomExit({
                roomId: 'twisted-grove'
            })
        ).toEqual({ destinationRoomId: 'twisted-grove' });
    });

    it('builds level transition intent', () => {
        expect(
            movementIntentForLevelTransition({
                direction: 'down',
                toLevelId: 'level-2',
                toRoomId: 'entry',
                toLabel: 'Entry',
                label: 'Stairs down',
                actionText: 'descend the staircase'
            })
        ).toEqual({
            levelTransition: {
                kind: 'descend',
                toLevelId: 'level-2',
                toRoomId: 'entry'
            }
        });
    });

    it('formats action text for chat', () => {
        expect(actionTextForRoomExit('e', 'Twisted Grove')).toBe('Head east into Twisted Grove.');
    });
});
