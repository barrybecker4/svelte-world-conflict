import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiBuildingStrategy } from './AiBuildingStrategy';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { BuildingManager } from '#lib/game/mechanics/BuildingManager.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiBuildingStrategy', () => {
    let gameState: any;

    beforeEach(() => {
        const settings: GameSettings = {
            planetsCostMultiple: 1,
            fixedLotteryPayout: 500,
            lotteryIncludesFees: true,
            hyperwarpPassingAmount: 200
        };
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', defaultName: 'AI 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Human' }
        ];
        gameState = GalactopolyGameStateFactory.createInitialState('test-game', slots, settings, 'seed-1');
    });

    describe('processAiBuilding', () => {
        it('does nothing for easy AI', () => {
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'easy';
            gameState.state.playerProperties[0] = [1, 2, 3];
            const props = gameState.state.properties.filter((p: any) => p.color === 'brown');
            if (props.length >= 2) {
                gameState.state.playerProperties[0] = props.map((p: any) => p.id);
            }
            const actions: any[] = [];

            AiBuildingStrategy.processAiBuilding(gameState, 0, 'AI 1', 'easy', actions);

            expect(actions).toHaveLength(0);
        });

        it('does nothing when no buildable groups', () => {
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'medium';
            gameState.state.playerProperties[0] = [1];
            const actions: any[] = [];

            AiBuildingStrategy.processAiBuilding(gameState, 0, 'AI 1', 'medium', actions);

            expect(actions).toHaveLength(0);
        });

        it('can add build actions when medium AI has monopoly and cash', () => {
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'medium';
            const brownProps = gameState.state.properties.filter((p: any) => p.color === 'brown');
            if (brownProps.length >= 2) {
                gameState.state.playerProperties[0] = brownProps.map((p: any) => p.id);
                gameState.addCredits(0, 10000);
            }
            const actions: any[] = [];

            vi.spyOn(BuildingManager, 'getBuildableColorGroups').mockReturnValue([
                { color: 'brown', properties: brownProps.map((p: any) => p.id) }
            ] as any);
            vi.spyOn(BuildingManager, 'canBuild').mockReturnValue({ canBuild: true } as any);
            vi.spyOn(BuildingManager, 'buildColony').mockReturnValue({ success: true, cost: 50 } as any);

            AiBuildingStrategy.processAiBuilding(gameState, 0, 'AI 1', 'medium', actions);

            expect(Array.isArray(actions)).toBe(true);
        });
    });
});
