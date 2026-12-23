import { describe, it, expect } from 'vitest';
import { SELECT_SOURCE, BUILD, IDLE } from '#lib/game/mechanics/moveConstants.js';
import { resolveActingPlayerSlot, getSidePanelInstructionText } from './sidePanelTurnDisplay.js';

describe('resolveActingPlayerSlot', () => {
    it('uses authoritative currentPlayerSlot when not replaying', () => {
        expect(resolveActingPlayerSlot(2, null, null)).toBe(2);
        expect(resolveActingPlayerSlot(1, undefined, undefined)).toBe(1);
    });

    it('prefers replay banner player over currentPlayerSlot', () => {
        // Authoritative state may already be on Crimson (1) while Lavender (3) banner shows
        expect(resolveActingPlayerSlot(1, 3, null)).toBe(3);
    });

    it('prefers in-progress replaying slot over currentPlayerSlot', () => {
        expect(resolveActingPlayerSlot(1, null, 3)).toBe(3);
    });

    it('prefers replay banner over replaying slot when both set', () => {
        expect(resolveActingPlayerSlot(0, 2, 3)).toBe(2);
    });

    it('treats slot 0 as a valid replay slot (not nullish)', () => {
        expect(resolveActingPlayerSlot(2, 0, null)).toBe(0);
        expect(resolveActingPlayerSlot(2, null, 0)).toBe(0);
    });
});

describe('getSidePanelInstructionText', () => {
    it('names the acting player when it is not the local player', () => {
        expect(
            getSidePanelInstructionText({
                actingPlayerName: 'Lavender',
                actingPlayerSlot: 3,
                localPlayerSlot: 0,
                moveMode: IDLE
            })
        ).toBe('Lavender is taking their turn.');
    });

    it('keeps other-player status even when moveMode is a local interaction mode', () => {
        expect(
            getSidePanelInstructionText({
                actingPlayerName: 'Crimson',
                actingPlayerSlot: 1,
                localPlayerSlot: 0,
                moveMode: SELECT_SOURCE
            })
        ).toBe('Crimson is taking their turn.');
    });

    it('shows local move instructions when the acting slot is the local player', () => {
        expect(
            getSidePanelInstructionText({
                actingPlayerName: 'Emerald',
                actingPlayerSlot: 0,
                localPlayerSlot: 0,
                moveMode: BUILD
            })
        ).toBe('Click on a temple to buy soldiers or upgrades.');
    });

    it('falls through to local instructions when other-player name is missing', () => {
        expect(
            getSidePanelInstructionText({
                actingPlayerName: null,
                actingPlayerSlot: 2,
                localPlayerSlot: 0,
                moveMode: IDLE
            })
        ).toContain('Click on a region');
    });
});
