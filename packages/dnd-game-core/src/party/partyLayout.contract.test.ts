import { describe, expect, it } from 'vitest';
import { ravineGame } from '../__tests__/helpers/gameFixtures';
import { actionMessage, emptyBeatPlan } from '../__tests__/helpers/structuredInputs';
import { createUnifiedPartyLayout } from './partyLayout';
import { layoutFromPartition } from './partyLayoutFromText';
import { enrichBeatPlanPartyRegroup } from './partyRegroup';
import { applyPartyLayoutFromPlan } from '../turn/apply/applyPlayerBeatPlan';

describe('party layout seam contract', () => {
    it('does not apply split when beat plan signals door or check focus', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 12 }],
                doorStates: [{ from: 'a', to: 'b', open: true }],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'pick the lock' },
                            { sheetIds: ['1'], actionText: 'wait in the hall' }
                        ]
                    }
                }
            },
            [actionMessage('Pick the lock')]
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('enrichBeatPlanPartyRegroup sets regroup from structured movement toward another group room', () => {
        const game = ravineGame('ravine-stairs');
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);
        game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
        game.dnd.explorationMap!.positions['1'] = 'twisted-grove';

        const enriched = enrichBeatPlanPartyRegroup(
            game,
            emptyBeatPlan({ movement: { destinationRoomId: 'twisted-grove' } }),
            0
        );
        expect(enriched.partyLayout?.regroup).toBe(true);
    });
});
