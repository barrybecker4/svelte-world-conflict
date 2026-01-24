import { describe, expect, it, vi, afterEach } from 'vitest';
import { AiTurnProcessor } from './AiTurnProcessor';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';

function createFakeGameStorage(gameStateJson: any) {
    const game = { gameState: gameStateJson, lastUpdateAt: Date.now() };

    return {
        getGame: vi.fn(async () => game),
        getGameStrong: vi.fn(async () => game),
        saveGame: vi.fn(async () => {}),
        saveGameStrong: vi.fn(async () => ({ lastUpdateAt: Date.now() }))
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiTurnProcessor (jail)', () => {
    it('does not deadlock when AI is in jail and fails to roll doubles', async () => {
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

        const gameState = GalactopolyGameStateFactory.createInitialState('game-1', slots, settings, 'seed-1');

        gameState.currentPlayerSlot = 0;
        gameState.putPlayerInJail(0);

        // Avoid network during tests (WebSocket notifier uses fetch)
        globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' } as any));

        vi.spyOn(DiceRoller, 'roll').mockReturnValue({
            die1: 1,
            die2: 2,
            total: 3,
            isDoubles: false
        });

        const storage = createFakeGameStorage(gameState.toJSON());

        const result = await AiTurnProcessor.processAiTurn(gameState, 0, 'game-1', storage as any);

        expect(result.success).toBe(true);
        expect(result.gameState.isPlayerInJail(0)).toBe(true);
        expect(result.gameState.state.hasRolled).toBe(true);
        expect(result.gameState.getJailStatus(0)?.turns).toBe(1);
        expect(storage.saveGameStrong).toHaveBeenCalled();
    });

    it('moves and completes turn when AI rolls doubles to escape jail', async () => {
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

        const gameState = GalactopolyGameStateFactory.createInitialState('game-2', slots, settings, 'seed-2');

        gameState.currentPlayerSlot = 0;
        gameState.putPlayerInJail(0);

        const startPos = gameState.getPlayerPosition(0);

        // Avoid network during tests (WebSocket notifier uses fetch)
        globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' } as any));

        vi.spyOn(DiceRoller, 'roll').mockReturnValue({
            die1: 3,
            die2: 3,
            total: 6,
            isDoubles: true
        });

        const storage = createFakeGameStorage(gameState.toJSON());

        const result = await AiTurnProcessor.processAiTurn(gameState, 0, 'game-2', storage as any);

        expect(result.success).toBe(true);
        expect(result.gameState.isPlayerInJail(0)).toBe(false);
        expect(result.gameState.state.hasRolled).toBe(true);
        expect(result.gameState.getPlayerPosition(0)).not.toBe(startPos);
        expect(result.gameState.state.recentMovementReplays.length).toBeGreaterThan(0);
        expect(storage.saveGameStrong).toHaveBeenCalled();
    });
});


