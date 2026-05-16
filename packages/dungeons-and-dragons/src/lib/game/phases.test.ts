import { describe, it, expect } from 'vitest';
import { createInitialDndState, createStarterSheet } from './phases';
import type { Player, PlayerSetup } from './types';

describe('createStarterSheet', () => {
    it('uses chosen race and class', () => {
        const sheet = createStarterSheet(0, 'Aldric', 'Wizard', 'Elf');
        expect(sheet.race).toBe('Elf');
        expect(sheet.class).toBe('Wizard');
        expect(sheet.name).toBe('Aldric');
    });
});

describe('createInitialDndState', () => {
    const players: Player[] = [
        { slotIndex: 0, name: 'Aldric', color: '#fff', isAI: false },
        { slotIndex: 1, name: 'Brina', color: '#000', isAI: false }
    ];

    it('applies playerSetups when building sheets', () => {
        const setups: Record<string, PlayerSetup> = {
            '0': { characterName: 'Aldric', race: 'Elf', charClass: 'Wizard' },
            '1': { characterName: 'Brina', race: 'Dwarf', charClass: 'Cleric' }
        };
        const state = createInitialDndState('sunless-citadel', players, setups);
        expect(state.sheets['0']?.race).toBe('Elf');
        expect(state.sheets['0']?.class).toBe('Wizard');
        expect(state.sheets['1']?.race).toBe('Dwarf');
        expect(state.sheets['1']?.class).toBe('Cleric');
    });

    it('falls back to suggested classes without setups', () => {
        const state = createInitialDndState('sunless-citadel', players);
        expect(state.sheets['0']?.class).toBe('Fighter');
        expect(state.sheets['1']?.class).toBe('Cleric');
    });
});
