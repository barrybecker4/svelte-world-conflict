import { describe, it, expect } from 'vitest';
import { createInitialDndState } from '../lifecycle/phases';
import type { GameRecord } from '../types';
import { getScenarioById } from './scenarios';
import {
    isPrimaryCompletionGateSatisfied,
    stripUnmetPrimaryCompletion
} from './primaryCompletionGate';
import { mergeObjectiveCompletionsIntoBookkeepingDiff } from './objectiveSync';

function citadelGame(activeLevelId: string, inventory: { id: string; name: string }[] = []): GameRecord {
    const dnd = createInitialDndState('sunless-citadel', [{ slotIndex: 0, name: 'Hero', color: '#f00' }]);
    dnd.campaignLevels = {
        activeLevelId,
        mode: 'blueprint',
        levelsById: {}
    };
    if (inventory.length > 0) {
        dnd.sheets['0'].inventory = inventory.map((item) => ({
            ...item,
            quantity: 1
        }));
    }
    return {
        createdAt: 0, hostSlotIndex: 0, maxPlayers: 0, players: [],
        gameId: 'test-game',
        status: 'ACTIVE',
        lastUpdateAt: Date.now(),
        dnd
    };
}

describe('primaryCompletionGate', () => {
    const scenario = getScenarioById('sunless-citadel')!;

    it('blocks primary completion while party is still in the citadel', () => {
        const game = citadelGame('citadel_l2');
        expect(isPrimaryCompletionGateSatisfied(game, scenario.primaryCompletionGate)).toBe(false);
    });

    it('blocks primary completion on surface without the sapling', () => {
        const game = citadelGame('ravine_approach');
        expect(isPrimaryCompletionGateSatisfied(game, scenario.primaryCompletionGate)).toBe(false);
    });

    it('allows primary completion on surface with sapling in inventory', () => {
        const game = citadelGame('ravine_approach', [
            { id: 'enchanted-sapling', name: 'Enchanted Sapling' }
        ]);
        expect(isPrimaryCompletionGateSatisfied(game, scenario.primaryCompletionGate)).toBe(true);
    });

    it('strips premature primaryComplete from bookkeeping diff', () => {
        const game = citadelGame('citadel_l2');
        const { diff, stripped } = stripUnmetPrimaryCompletion(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { primaryComplete: true }
            },
            game,
            scenario
        );
        expect(stripped).toBe(true);
        expect(diff.objectiveUpdate?.primaryComplete).toBeUndefined();
    });

    it('does not merge beat plan primary when gate is unmet', () => {
        const game = citadelGame('citadel_l2');
        const diff = mergeObjectiveCompletionsIntoBookkeepingDiff(
            { deltas: [], events: [] },
            scenario,
            {
                movement: { status: 'none' },
                rolls: [],
                objectivesComplete: ['recover-sapling']
            },
            game
        );
        expect(diff.objectiveUpdate?.primaryComplete).toBeUndefined();
    });
});
