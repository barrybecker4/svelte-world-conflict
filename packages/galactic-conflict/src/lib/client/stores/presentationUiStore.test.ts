import { describe, expect, it } from 'vitest';
import type {
    ConquestEvent,
    PlayerEliminationEvent,
    ReinforcementEvent
} from '#lib/game/entities/gameTypes.js';
import {
    appendPresentationEvents,
    createEmptyPendingPresentationUi,
    drainBattleUnmaskTexts,
    drainReadyPresentationTexts,
    type PendingPresentationUi
} from './presentationUiStore';

function reinforcement(overrides?: Partial<ReinforcementEvent>): ReinforcementEvent {
    return {
        id: 're-1',
        planetId: 1,
        planetName: 'Homeworld',
        playerId: 0,
        playerName: 'Aurora',
        playerColor: '#0f0',
        ships: 4,
        timestamp: 1,
        ...overrides
    };
}

function conquest(overrides?: Partial<ConquestEvent>): ConquestEvent {
    return {
        id: 'cq-1',
        planetId: 2,
        planetName: 'Outpost',
        attackerPlayerId: 0,
        attackerName: 'Aurora',
        attackerColor: '#0f0',
        ships: 3,
        timestamp: 1,
        ...overrides
    };
}

function elimination(overrides?: Partial<PlayerEliminationEvent>): PlayerEliminationEvent {
    return {
        id: 'el-1',
        planetId: 2,
        planetName: 'Outpost',
        playerId: 1,
        playerName: 'Bill',
        playerColor: '#f00',
        timestamp: 1,
        ...overrides
    };
}

describe('appendPresentationEvents', () => {
    it('merges and dedupes by id', () => {
        let pending = createEmptyPendingPresentationUi();
        pending = appendPresentationEvents(pending, {
            reinforcementEvents: [reinforcement({ id: 'a', ships: 4 })]
        });
        pending = appendPresentationEvents(pending, {
            reinforcementEvents: [
                reinforcement({ id: 'a', ships: 4 }),
                reinforcement({ id: 'b', ships: 2 })
            ]
        });
        expect(pending.reinforcements).toHaveLength(2);
        expect(pending.reinforcements.map(e => e.id)).toEqual(['a', 'b']);
    });
});

describe('drainReadyPresentationTexts', () => {
    it('shows reinforcements immediately when no battle at planet', () => {
        const pending: PendingPresentationUi = {
            ...createEmptyPendingPresentationUi(),
            reinforcements: [reinforcement({ ships: 4 })]
        };
        const { texts, pending: remaining } = drainReadyPresentationTexts(pending, new Set());
        expect(texts).toEqual([
            expect.objectContaining({
                id: 're-1',
                text: '+4 Reinforcements',
                color: '#0f0'
            })
        ]);
        expect(remaining.reinforcements).toHaveLength(0);
    });

    it('defers reinforcements while battle is active at that planet', () => {
        const pending: PendingPresentationUi = {
            ...createEmptyPendingPresentationUi(),
            reinforcements: [reinforcement({ planetId: 7, ships: 4 })]
        };
        const { texts, pending: remaining } = drainReadyPresentationTexts(pending, new Set([7]));
        expect(texts).toHaveLength(0);
        expect(remaining.reinforcements).toHaveLength(1);
    });

    it('delays elimination after conquest toast on same planet', () => {
        const pending: PendingPresentationUi = {
            ...createEmptyPendingPresentationUi(),
            conquests: [conquest()],
            eliminations: [elimination()]
        };
        const { texts } = drainReadyPresentationTexts(pending, new Set());
        expect(texts.find(t => t.id === 'cq-1')?.text).toBe('Conquered!');
        expect(texts.find(t => t.id === 'el-1')).toEqual(
            expect.objectContaining({ delayMs: 1500, text: 'Bill has been eliminated!' })
        );
    });
});

describe('drainBattleUnmaskTexts', () => {
    it('flushes deferred reinforcements when battle closes (2 survivors + 4 reinforce → +4 toast)', () => {
        const pending: PendingPresentationUi = {
            ...createEmptyPendingPresentationUi(),
            reinforcements: [reinforcement({ planetId: 1, ships: 4 })]
        };
        const { texts, pending: remaining } = drainBattleUnmaskTexts(
            pending,
            { planetId: 1, winnerShipsRemaining: 2, winnerColor: '#0f0' },
            6
        );
        expect(texts.map(t => t.text)).toEqual(['+4 Reinforcements']);
        expect(remaining.reinforcements).toHaveLength(0);
    });

    it('shows leftover +N when live ships exceed survivors with no reinforcements (AI build)', () => {
        const pending = createEmptyPendingPresentationUi();
        const { texts } = drainBattleUnmaskTexts(
            pending,
            { planetId: 3, winnerShipsRemaining: 2, winnerColor: '#00f' },
            5
        );
        expect(texts).toEqual([
            expect.objectContaining({
                planetId: 3,
                text: '+3',
                color: '#00f'
            })
        ]);
    });

    it('attributes reinforce ships before AI delta (survivors 2 + reinforce 4 + AI 3 = live 9)', () => {
        const pending: PendingPresentationUi = {
            ...createEmptyPendingPresentationUi(),
            reinforcements: [reinforcement({ planetId: 1, ships: 4 })]
        };
        const { texts } = drainBattleUnmaskTexts(
            pending,
            { planetId: 1, winnerShipsRemaining: 2, winnerColor: '#0f0' },
            9
        );
        expect(texts.map(t => t.text)).toEqual(['+4 Reinforcements', '+3']);
    });

    it('does not release events for other planets', () => {
        const pending: PendingPresentationUi = {
            ...createEmptyPendingPresentationUi(),
            reinforcements: [
                reinforcement({ id: 'here', planetId: 1, ships: 4 }),
                reinforcement({ id: 'elsewhere', planetId: 9, ships: 2 })
            ]
        };
        const { texts, pending: remaining } = drainBattleUnmaskTexts(
            pending,
            { planetId: 1, winnerShipsRemaining: 2, winnerColor: '#0f0' },
            6
        );
        expect(texts).toHaveLength(1);
        expect(remaining.reinforcements).toEqual([
            expect.objectContaining({ id: 'elsewhere', planetId: 9 })
        ]);
    });
});

describe('presentation-before-state freeze', () => {
    it('append then drainReady with active battle keeps reinforce pending until unmask', () => {
        let pending = appendPresentationEvents(createEmptyPendingPresentationUi(), {
            reinforcementEvents: [reinforcement({ ships: 4 })],
            battleReplays: []
        });
        const deferred = drainReadyPresentationTexts(pending, new Set([1]));
        expect(deferred.texts).toHaveLength(0);
        pending = deferred.pending;

        const flushed = drainBattleUnmaskTexts(
            pending,
            { planetId: 1, winnerShipsRemaining: 2, winnerColor: '#0f0' },
            6
        );
        expect(flushed.texts.map(t => t.text)).toEqual(['+4 Reinforcements']);
    });
});
