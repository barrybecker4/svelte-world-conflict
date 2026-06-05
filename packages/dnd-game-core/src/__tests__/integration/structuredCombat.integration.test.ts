import { describe, expect, it } from 'vitest';
import { ensurePartyLayout } from '../../party/partyMigration';
import { ravineTwoPcGame } from '../helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import { applyStructuredServerBeat } from '../../turn/server/applyStructuredServerBeat';

describe('structured combat integration', () => {
    it('awards XP when bookkeeping marks entities defeated after combat beat', async () => {
        const game = ravineTwoPcGame();
        ensurePartyLayout(game.dnd);
        const levelState =
            game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const roomId = levelState.blueprint.rooms[0]!.id;
        const monsterId = 'vine-snake-int';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId,
            label: 'Vine Snake',
            count: 1,
            entityId: 'snake'
        });
        levelState.revealState.entityStates[monsterId] = 'active';
        game.dnd.explorationMap!.positions['0'] = roomId;
        game.dnd.explorationMap!.positions['1'] = roomId;

        const result = await applyStructuredServerBeat({
            game,
            beatPlan: emptyBeatPlan({
                defeatedEntities: [monsterId]
            }),
            bookkeepingDiff: emptyBookkeepingDiff({
                mapUpdate: {
                    entityStates: [{ entityId: monsterId, state: 'defeated' }]
                }
            }),
            presentSlots: [0, 1]
        });

        expect(result.bookkeeping.combatDefeatEntityIds).toContain(monsterId);
        expect(game.dnd.sheets['0']!.xp).toBeGreaterThan(0);
        expect(levelState.revealState.entityStates[monsterId]).toBe('defeated');
    });
});
