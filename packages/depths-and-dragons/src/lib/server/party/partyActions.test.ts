import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { applyPartyMergeAll, applyPartySplit } from './partyActions';
import { ensureGameParty } from '@dnd/game-core/party/partyMigration';

describe('partyActions', () => {
    it('append split system message', () => {
        const game = createNewGameRecord('dnd-party', 'Alice', 3, PLAYER_COLORS);
        game.status = 'ACTIVE';
        game.dnd.sheets = {
            '0': { name: 'Alice' } as never,
            '1': { name: 'Bob' } as never,
            '2': { name: 'Carol' } as never
        };
        game.players[1]!.name = 'Bob';
        game.players[2]!.name = 'Carol';
        ensureGameParty(game);

        const msg = applyPartySplit(game, 0, [0, 1]);
        expect(msg.kind).toBe('system');
        expect(msg.text).toContain('split off');
    });

    it('merge all regroups party', () => {
        const game = createNewGameRecord('dnd-party', 'Alice', 2, PLAYER_COLORS);
        game.status = 'ACTIVE';
        game.dnd.sheets = {
            '0': { name: 'Alice' } as never,
            '1': { name: 'Bob' } as never
        };
        game.players[1]!.name = 'Bob';
        ensureGameParty(game);

        const msg = applyPartyMergeAll(game);
        expect(msg.text).toBe('The party regroups.');
        expect(game.dnd.party!.groups).toHaveLength(1);
    });
});
