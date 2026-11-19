import { describe, expect, it, vi } from 'vitest';
import { applyRoll } from '#lib/game/actions/commands/roll.js';
import { createTestGameState } from '#lib/game/mechanics/__tests__/testHelpers.js';
import { PROPERTIES } from '#lib/game/constants/properties.js';
import { logicalToPhysical, physicalToLogical } from '#lib/game/constants/movementOrder.js';

describe('applyRoll movement logging', () => {
    it('logs roll-dice and land-on for own property without pay-rent', () => {
        const property = PROPERTIES[0];
        const state = createTestGameState({ currentPlayerSlot: 0 });
        const playerSlot = 0;
        const startPosition = logicalToPhysical(physicalToLogical(property.position) - 2);

        state.setPlayerPosition(playerSlot, startPosition);
        state.addProperty(playerSlot, property.id);
        state.state.hasRolled = false;

        vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(1).mockReturnValueOnce(1);

        const result = applyRoll(state, playerSlot);
        const events = result.presentation?.playerEvents ?? [];
        const types = events.map(event => event.eventType);

        expect(types).toContain('roll-dice');
        expect(types).toContain('land-on');
        expect(types).not.toContain('pay-rent');
        expect(events.find(event => event.eventType === 'land-on')?.message).toContain('own property');
        expect(events.find(event => event.eventType === 'roll-dice')?.message).toContain('1 and 1');
    });

    it('logs hyperwarp-pass when player passes Hyperwarp', () => {
        const state = createTestGameState({ currentPlayerSlot: 0 });
        const playerSlot = 0;
        const startPosition = logicalToPhysical(38);

        state.setPlayerPosition(playerSlot, startPosition);
        state.state.hasRolled = false;

        vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(1).mockReturnValueOnce(2);

        const result = applyRoll(state, playerSlot);
        const events = result.presentation?.playerEvents ?? [];

        expect(events.some(event => event.eventType === 'hyperwarp-pass')).toBe(true);
        expect(events.some(event => event.eventType === 'roll-dice')).toBe(true);
    });
});
