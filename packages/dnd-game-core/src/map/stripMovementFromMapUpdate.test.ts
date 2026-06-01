import { describe, expect, it } from 'vitest';
import { stripMovementFromMapUpdate } from './stripMovementFromMapUpdate';

describe('stripMovementFromMapUpdate', () => {
    it('returns undefined for undefined input', () => {
        expect(stripMovementFromMapUpdate(undefined)).toBeUndefined();
    });

    it('strips move, reveal, discover, and levelTransition', () => {
        const result = stripMovementFromMapUpdate({
            move: [{ slot: '0', locationId: 'room-a' }],
            reveal: ['room-b'],
            discover: [{ id: 'room-c', label: 'Room C' }],
            levelTransition: { toLevelId: 'l2', toRoomId: 'entry' },
            doorStates: [{ from: 'a', to: 'b', state: 'open' }],
            entityStates: [{ entityId: 'goblin', state: 'defeated' }]
        });
        expect(result?.move).toBeUndefined();
        expect(result?.reveal).toBeUndefined();
        expect(result?.discover).toBeUndefined();
        expect(result?.levelTransition).toBeUndefined();
        expect(result?.doorStates).toEqual([{ from: 'a', to: 'b', state: 'open' }]);
        expect(result?.entityStates).toEqual([{ entityId: 'goblin', state: 'defeated' }]);
    });
});
