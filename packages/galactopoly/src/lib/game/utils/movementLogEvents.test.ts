import { describe, expect, it } from 'vitest';
import {
    createCardMoneyEvent,
    createHyperwarpPassEvent,
    createLandingEvent,
    createRollDiceEvent,
    formatHyperwarpPassMessage,
    formatLandingMessage,
    formatRollDiceMessage
} from './movementLogEvents';
import { createTestGameState, createTestPlayer } from '#lib/game/mechanics/__tests__/testHelpers.js';
import { PROPERTIES } from '#lib/game/constants/properties.js';
import { LandingHandler } from '#lib/game/mechanics/LandingHandler.js';

describe('movementLogEvents', () => {
    const player = createTestPlayer(0, 'Alice');

    describe('formatRollDiceMessage', () => {
        it('includes die values and total', () => {
            const message = formatRollDiceMessage('Alice', 0, { die1: 3, die2: 4, total: 7, isDoubles: false });
            expect(message).toContain('3 and 4');
            expect(message).toContain('(7)');
        });

        it('appends doubles suffix when rolled doubles', () => {
            const message = formatRollDiceMessage('Alice', 0, { die1: 2, die2: 2, total: 4, isDoubles: true });
            expect(message).toContain('doubles');
        });
    });

    describe('createRollDiceEvent', () => {
        it('uses roll-dice event type', () => {
            const event = createRollDiceEvent(player, { die1: 5, die2: 6, total: 11, isDoubles: false });
            expect(event.eventType).toBe('roll-dice');
            expect(event.message).toContain('5 and 6');
        });
    });

    describe('createHyperwarpPassEvent', () => {
        it('includes hyperwarp amount', () => {
            const message = formatHyperwarpPassMessage('Alice', 0, 200);
            expect(message).toContain('200');
            expect(message).toContain('Hyperwarp');

            const event = createHyperwarpPassEvent(player, 200);
            expect(event.eventType).toBe('hyperwarp-pass');
        });
    });

    describe('formatLandingMessage', () => {
        it('includes own property suffix when player owns the property', () => {
            const state = createTestGameState();
            const property = PROPERTIES[0];
            state.addProperty(0, property.id);
            const landingAction = LandingHandler.handleLanding(state, 0, property.position);

            const message = formatLandingMessage(state, 'Alice', 0, property.position, landingAction);
            expect(message).toContain('own property');
        });

        it('includes opponent owner name for pay-rent landing', () => {
            const state = createTestGameState();
            const property = PROPERTIES[0];
            state.addProperty(1, property.id);
            const landingAction = LandingHandler.handleLanding(state, 0, property.position, 7);

            const message = formatLandingMessage(state, 'Alice', 0, property.position, landingAction);
            expect(message).toContain('owned by');
            expect(message).toContain('Player 2');
        });

        it('includes unowned suffix for buy-property landing', () => {
            const state = createTestGameState();
            const property = PROPERTIES[0];
            const landingAction = LandingHandler.handleLanding(state, 0, property.position);

            const message = formatLandingMessage(state, 'Alice', 0, property.position, landingAction);
            expect(message).toContain('unowned');
        });
    });

    describe('createLandingEvent', () => {
        it('returns land-on event for owned property', () => {
            const state = createTestGameState();
            const property = PROPERTIES[0];
            state.addProperty(0, property.id);
            const landingAction = LandingHandler.handleLanding(state, 0, property.position);

            const event = createLandingEvent(state, player, property.position, landingAction);
            expect(event?.eventType).toBe('land-on');
            expect(event?.message).toContain('own property');
        });
    });

    describe('createCardMoneyEvent', () => {
        it('formats credit gain', () => {
            const event = createCardMoneyEvent(player, 150, 'Stellar Dividend');
            expect(event.eventType).toBe('money');
            expect(event.message).toContain('collects');
            expect(event.message).toContain('150');
            expect(event.message).toContain('Stellar Dividend');
        });

        it('formats credit loss', () => {
            const event = createCardMoneyEvent(player, -75, 'Repair Bill');
            expect(event.message).toContain('pays');
            expect(event.message).toContain('75');
        });
    });
});
