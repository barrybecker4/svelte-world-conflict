import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import type { BattleReplay, Planet } from '$lib/game/entities/gameTypes';
import {
    battleAnimations,
    clearAllBattleAnimations,
    queueBattleReplay,
    removeBattleAnimation
} from '$lib/client/stores/battleAnimationStore';
import {
    processSimulationPresentation,
    resetSimulationPresentationTracking,
    useBattleCoordinator
} from './useBattleCoordinator';

vi.mock('$lib/client/audio', () => ({
    audioSystem: {
        playSound: vi.fn()
    },
    SOUNDS: {
        BATTLE_ALARM: 'BATTLE_ALARM',
        SHIP_DESTROYED: 'SHIP_DESTROYED',
        PLANET_CONQUERED: 'PLANET_CONQUERED'
    }
}));

function createReplay(overrides?: Partial<BattleReplay>): BattleReplay {
    return {
        id: 'replay-1',
        planetId: 1,
        planetName: 'Test Planet',
        attackerPlayerId: 0,
        attackerName: 'Attacker',
        attackerColor: '#f00',
        attackerInitialShips: 17,
        defenderPlayerId: 1,
        defenderName: 'Defender',
        defenderColor: '#00f',
        defenderInitialShips: 1,
        rounds: [],
        winnerId: 0,
        winnerShipsRemaining: 16,
        timestamp: Date.now(),
        ...overrides
    };
}

describe('processSimulationPresentation', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        clearAllBattleAnimations();
        resetSimulationPresentationTracking();
    });

    afterEach(() => {
        clearAllBattleAnimations();
        resetSimulationPresentationTracking();
        vi.useRealTimers();
    });

    it('queues new replay batches and ignores overlapping ids from prior batches', () => {
        const batchA = [
            createReplay({ id: 'a1', planetId: 1 }),
            createReplay({ id: 'a2', planetId: 2 })
        ];
        processSimulationPresentation({ battleReplays: batchA });
        expect(get(battleAnimations).size).toBe(2);

        processSimulationPresentation({
            battleReplays: [createReplay({ id: 'a1', planetId: 1 }), createReplay({ id: 'b1', planetId: 3 })]
        });

        expect(get(battleAnimations).has('a1')).toBe(true);
        expect(get(battleAnimations).has('b1')).toBe(true);
        expect(get(battleAnimations).size).toBe(3);
    });

    it('does not re-queue an identical presentation batch (HTTP then WS)', () => {
        const batch = [createReplay({ id: 'same-1', planetId: 1 })];
        processSimulationPresentation({ battleReplays: batch });
        processSimulationPresentation({ battleReplays: batch });
        expect(get(battleAnimations).size).toBe(1);
    });
});

describe('useBattleCoordinator.getDisplayPlanet', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        clearAllBattleAnimations();
        resetSimulationPresentationTracking();
    });

    afterEach(() => {
        clearAllBattleAnimations();
        resetSimulationPresentationTracking();
        vi.useRealTimers();
    });

    it('freezes defender ships during battle and shows replay survivors at outcome', async () => {
        const { getDisplayPlanet } = useBattleCoordinator();
        const realPlanet = {
            id: 1,
            name: 'Test Planet',
            ownerId: 0,
            ships: 16,
            volume: 1,
            resources: 0,
            position: { x: 0, y: 0 }
        } as Planet;

        queueBattleReplay(
            createReplay({
                id: 'freeze-1',
                defenderPlayerId: 1,
                defenderInitialShips: 1,
                winnerId: 0,
                winnerShipsRemaining: 16,
                rounds: []
            })
        );

        const midBattle = getDisplayPlanet(realPlanet, get(battleAnimations));
        expect(midBattle.ownerId).toBe(1);
        expect(midBattle.ships).toBe(1);

        await vi.advanceTimersByTimeAsync(600 + 100);
        const afterOutcome = getDisplayPlanet(realPlanet, get(battleAnimations));
        expect(afterOutcome.ownerId).toBe(0);
        expect(afterOutcome.ships).toBe(16);
    });

    it('shows battle survivors at outcome even when live planet already includes post-battle builds (3 vs 8)', async () => {
        const { getDisplayPlanet } = useBattleCoordinator();
        // Live state after same-tick AI build (survivors 3 + built 5)
        const livePlanet = {
            id: 1,
            name: 'Zeta Prime',
            ownerId: 0,
            ships: 8,
            volume: 1,
            resources: 0,
            position: { x: 0, y: 0 }
        } as Planet;

        queueBattleReplay(
            createReplay({
                id: 'outcome-mismatch',
                attackerPlayerId: 0,
                defenderPlayerId: 1,
                attackerInitialShips: 4,
                defenderInitialShips: 4,
                winnerId: 0,
                winnerShipsRemaining: 3,
                rounds: []
            })
        );

        await vi.advanceTimersByTimeAsync(600 + 100);
        const afterOutcome = getDisplayPlanet(livePlanet, get(battleAnimations));
        expect(afterOutcome.ownerId).toBe(0);
        expect(afterOutcome.ships).toBe(3);
    });

    it('presentation-before-state: queued replay freezes planet even when live state is already post-battle', () => {
        const { getDisplayPlanet } = useBattleCoordinator();
        // Simulates WS applying presentation first, then painting conquered planet (2 ships, green)
        processSimulationPresentation({
            battleReplays: [
                createReplay({
                    id: 'flash-guard',
                    defenderPlayerId: 1,
                    defenderInitialShips: 12,
                    winnerId: 0,
                    winnerShipsRemaining: 2,
                    rounds: []
                })
            ]
        });

        const livePostBattle = {
            id: 1,
            name: "Bill's Homeworld",
            ownerId: 0,
            ships: 2,
            volume: 1,
            resources: 0,
            position: { x: 0, y: 0 }
        } as Planet;

        const displayed = getDisplayPlanet(livePostBattle, get(battleAnimations));
        expect(displayed.ownerId).toBe(1);
        expect(displayed.ships).toBe(12);
    });
});

describe('same-planet four-replay queue (17 vs 1 style)', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        clearAllBattleAnimations();
    });

    afterEach(() => {
        clearAllBattleAnimations();
        vi.useRealTimers();
    });

    it('never shows more than one active animation for the same planet', async () => {
        const replays = [1, 2, 3, 4].map(i =>
            createReplay({
                id: `bill-17-${i}`,
                planetId: 1,
                attackerInitialShips: 17,
                defenderInitialShips: 1,
                rounds: []
            })
        );

        for (const replay of replays) {
            queueBattleReplay(replay);
        }

        expect(get(battleAnimations).size).toBe(1);
        expect(get(battleAnimations).has('bill-17-1')).toBe(true);

        for (let i = 0; i < 3; i++) {
            removeBattleAnimation(`bill-17-${i + 1}`);
            expect(get(battleAnimations).size).toBe(1);
            expect(get(battleAnimations).has(`bill-17-${i + 2}`)).toBe(true);
        }

        removeBattleAnimation('bill-17-4');
        expect(get(battleAnimations).size).toBe(0);
    });
});
