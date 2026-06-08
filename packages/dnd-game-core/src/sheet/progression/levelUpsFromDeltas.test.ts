import { describe, expect, it } from 'vitest';
import { ravineGame } from '../../__tests__/helpers/gameFixtures';
import { applySheetDelta } from '../apply/applySheetDelta';
import { levelUpsFromBookkeepingDeltas } from './levelUpsFromDeltas';

describe('levelUpsFromBookkeepingDeltas', () => {
    it('returns level-up change when applied xp delta crosses a threshold', () => {
        const game = ravineGame();
        const delta = { sheetId: '0', xpAdd: 300 };
        game.dnd.sheets['0'] = applySheetDelta(game.dnd.sheets['0']!, delta);

        const levelUps = levelUpsFromBookkeepingDeltas(game, [delta]);

        expect(levelUps).toHaveLength(1);
        expect(levelUps[0]!.toLevel).toBe(2);
        expect(game.dnd.sheets['0']!.level).toBe(1);
        expect(game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });

    it('ignores deltas without xp fields', () => {
        const game = ravineGame();
        expect(levelUpsFromBookkeepingDeltas(game, [{ sheetId: '0', hp: { current: 5 } }])).toEqual(
            []
        );
    });
});
