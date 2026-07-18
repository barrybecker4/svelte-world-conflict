import { describe, expect, it } from 'vitest';
import { applySheetDeltasFromBookkeeping } from './applySheetDeltasFromBookkeeping';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { createCompanionSheet } from '../../companion/companionSheet';

describe('applySheetDeltasFromBookkeeping companions', () => {
    it('applies deltas to companionSheets by companion id', () => {
        const game = ravineGame();
        game.dnd.companionSheets = {
            'npc-mira': createCompanionSheet('npc-mira', 'Mira', 'guide')
        };
        const max = game.dnd.companionSheets['npc-mira']!.hp.max;
        applySheetDeltasFromBookkeeping(game, [
            { sheetId: 'npc-mira', hp: { current: Math.max(1, max - 3) } }
        ]);
        expect(game.dnd.companionSheets['npc-mira']!.hp.current).toBe(Math.max(1, max - 3));
        expect(game.dnd.sheets['0']!.hp.current).toBe(game.dnd.sheets['0']!.hp.max);
    });
});
