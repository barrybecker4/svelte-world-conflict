import { describe, it, expect } from 'vitest';
import { hasOpenSlots } from './gameSlots';
import type { GameRecord } from './types';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

const settings = { boardPreset: 'medium', speed: 1 } as GameSettings;

function game(slots: PlayerSlot[], players: GameRecord['players'] = []): Pick<GameRecord, 'pendingConfiguration' | 'players'> {
    return {
        players,
        pendingConfiguration: { playerSlots: slots, settings }
    };
}

describe('hasOpenSlots', () => {
    it('returns false without pending configuration', () => {
        expect(hasOpenSlots({ players: [] })).toBe(false);
    });

    it('returns true when an Open slot is unoccupied', () => {
        expect(
            hasOpenSlots(
                game([
                    { slotIndex: 0, type: 'Set', name: 'A' },
                    { slotIndex: 1, type: 'Open' }
                ], [{ slotIndex: 0, name: 'A', color: '#fff', isAI: false }])
            )
        ).toBe(true);
    });

    it('returns false when Open slot is occupied', () => {
        expect(
            hasOpenSlots(
                game(
                    [
                        { slotIndex: 0, type: 'Open' },
                        { slotIndex: 1, type: 'AI', difficulty: 'easy' }
                    ],
                    [{ slotIndex: 0, name: 'A', color: '#fff', isAI: false }]
                )
            )
        ).toBe(false);
    });

    it('ignores Disabled and Set-only lobbies', () => {
        expect(
            hasOpenSlots(
                game([
                    { slotIndex: 0, type: 'Set', name: 'A' },
                    { slotIndex: 1, type: 'Disabled' }
                ])
            )
        ).toBe(false);
    });
});
