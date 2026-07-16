import { describe, it, expect } from 'vitest';
import { createInitialDndState } from '../lifecycle/phases';
import type { GameRecord } from '../types';
import { getScenarioById } from './scenarios';
import { isPrimaryCompletionGateSatisfied, stripUnmetPrimaryCompletion } from './primaryCompletionGate';
import { mergeObjectiveCompletionsIntoBookkeepingDiff } from './objectiveSync';

function citadelGame(activeLevelId: string, inventory: { id: string; name: string }[] = []): GameRecord {
    const dnd = createInitialDndState('sunless-citadel', [{ slotIndex: 0, name: 'Hero', color: '#f00' }]);
    dnd.campaignLevels = {
        activeLevelId,
        mode: 'blueprint',
        levelsById: {}
    };
    if (inventory.length > 0) {
        dnd.sheets['0'].inventory = inventory.map(item => ({
            ...item,
            quantity: 1
        }));
    }
    return {
        createdAt: 0,
        hostSlotIndex: 0,
        maxPlayers: 0,
        players: [],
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
        const game = citadelGame('ravine_approach', [{ id: 'enchanted-sapling', name: 'Enchanted Sapling' }]);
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

describe('crypt primaryCompletionGate', () => {
    const cryptScenario = getScenarioById('crypt-of-the-ember-king')!;

    function cryptGame(activeLevelId: string, roomId: string): GameRecord {
        const dnd = createInitialDndState('crypt-of-the-ember-king', [
            { slotIndex: 0, name: 'Hero', color: '#f00' }
        ]);
        dnd.campaignLevels = {
            activeLevelId,
            mode: 'blueprint',
            levelsById: {}
        };
        dnd.explorationMap = {
            locations: {
                [roomId]: { id: roomId, label: roomId, x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': roomId },
            exploredBySlot: { '0': [roomId] }
        };
        return {
            createdAt: 0,
            hostSlotIndex: 0,
            maxPlayers: 0,
            players: [],
            gameId: 'crypt-test',
            status: 'ACTIVE',
            lastUpdateAt: Date.now(),
            dnd
        };
    }

    it('blocks primary completion in ash-antechamber on crypt_l1', () => {
        const game = cryptGame('crypt_l1', 'ash-antechamber');
        expect(isPrimaryCompletionGateSatisfied(game, cryptScenario.primaryCompletionGate)).toBe(false);
    });

    it('allows primary completion only in ember-heart-chamber on crypt_l3', () => {
        const game = cryptGame('crypt_l3', 'ember-heart-chamber');
        expect(isPrimaryCompletionGateSatisfied(game, cryptScenario.primaryCompletionGate)).toBe(true);
    });

    it('strips premature primaryComplete while party is in ash-antechamber', () => {
        const game = cryptGame('crypt_l1', 'ash-antechamber');
        const { diff, stripped } = stripUnmetPrimaryCompletion(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { primaryComplete: true }
            },
            game,
            cryptScenario
        );
        expect(stripped).toBe(true);
        expect(diff.objectiveUpdate?.primaryComplete).toBeUndefined();
    });
});
