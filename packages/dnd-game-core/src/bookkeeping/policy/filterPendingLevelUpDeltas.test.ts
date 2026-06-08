import { describe, expect, it } from 'vitest';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { filterPendingLevelUpDeltas } from './filterPendingLevelUpDeltas';
import { enqueuePendingLevelUp } from '../../sheet/progression/pendingLevelUp';

describe('filterPendingLevelUpDeltas', () => {
    it('strips level and hp.max for sheets with pending ceremony', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.xp = 300;
        enqueuePendingLevelUp(game, '0');

        const diff = {
            deltas: [
                { sheetId: '0', level: 2, hp: { max: 20, current: 20 }, spellAdd: [{ id: 'x', name: 'X', level: 1 }] }
            ],
            events: []
        };

        const { diff: filtered, stripped } = filterPendingLevelUpDeltas(diff, game);
        expect(stripped).toBeGreaterThan(0);
        expect(filtered.deltas[0]?.level).toBeUndefined();
        expect(filtered.deltas[0]?.hp?.max).toBeUndefined();
        expect(filtered.deltas[0]?.spellAdd).toBeUndefined();
    });
});
