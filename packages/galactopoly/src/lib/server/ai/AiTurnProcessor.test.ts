import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiTurnProcessor } from './AiTurnProcessor';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { DiceRoller } from '#lib/game/mechanics/DiceRoller.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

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

describe('AiTurnProcessor', () => {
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
        globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' }) as any);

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
        globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' }) as any);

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
        // Escape movement is presented by processAiTurns — no bare mid-turn snapshot
        expect(storage.saveGameStrong).not.toHaveBeenCalled();
    });

    describe('normal turn', () => {
        it('rolls, moves, and completes turn when not in jail', async () => {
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
            const gameState = GalactopolyGameStateFactory.createInitialState('game-3', slots, settings, 'seed-3');
            gameState.currentPlayerSlot = 0;

            globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' }) as any);

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 2,
                die2: 3,
                total: 5,
                isDoubles: false
            });
            vi.spyOn(DiceRoller, 'checkTripleDoubles').mockReturnValue(false);

            const storage = createFakeGameStorage(gameState.toJSON());
            const startPos = gameState.getPlayerPosition(0);

            const result = await AiTurnProcessor.processAiTurn(gameState, 0, 'game-3', storage as any);

            expect(result.success).toBe(true);
            expect(result.gameState.state.hasRolled).toBe(true);
            const endPos = result.gameState.getPlayerPosition(0);
            expect(endPos).toBe(5);
            expect(endPos).not.toBe(startPos);
            expect(result.actions.length).toBeGreaterThan(0);
            // Must not broadcast a bare destination snapshot here — processAiTurns
            // owns the presentation-bearing broadcast after advanceTurn.
            expect(storage.saveGameStrong).not.toHaveBeenCalled();
        });

        it('does not persistAndNotify after a normal move (avoids destination jump before animation)', async () => {
            const { AiActionExecutor } = await import('./AiActionExecutor');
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
            const gameState = GalactopolyGameStateFactory.createInitialState('game-3b', slots, settings, 'seed-3b');
            gameState.currentPlayerSlot = 0;

            globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' }) as any);
            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });
            vi.spyOn(DiceRoller, 'checkTripleDoubles').mockReturnValue(false);
            const persistSpy = vi.spyOn(AiActionExecutor, 'persistAndNotify');

            const storage = createFakeGameStorage(gameState.toJSON());
            await AiTurnProcessor.processAiTurn(gameState, 0, 'game-3b', storage as any);

            expect(persistSpy).not.toHaveBeenCalled();
        });
    });

    describe('triple doubles', () => {
        it('sends player to jail on third consecutive doubles', async () => {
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
            const gameState = GalactopolyGameStateFactory.createInitialState('game-4', slots, settings, 'seed-4');
            gameState.currentPlayerSlot = 0;
            gameState.state.doublesCount = 2;

            globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' }) as any);

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 3,
                die2: 3,
                total: 6,
                isDoubles: true
            });
            vi.spyOn(DiceRoller, 'checkTripleDoubles').mockReturnValue(true);

            const storage = createFakeGameStorage(gameState.toJSON());

            const result = await AiTurnProcessor.processAiTurn(gameState, 0, 'game-4', storage as any);

            expect(result.success).toBe(true);
            expect(result.gameState.isPlayerInJail(0)).toBe(true);
            expect(result.gameState.getPlayerPosition(0)).toBe(0);
            expect(
                result.actions.some(a => a.message?.includes('three doubles') || a.message?.includes('Prison'))
            ).toBe(true);
        });
    });
});
