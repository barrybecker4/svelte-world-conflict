import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiJailHandler } from './AiJailHandler';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { DiceRoller } from '#lib/game/mechanics/DiceRoller.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { AiActionExecutor } from './AiActionExecutor';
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

describe('AiJailHandler', () => {
    let gameState: any;
    let gameStorage: any;
    const gameId = 'test-game-1';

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

        gameState = GalactopolyGameStateFactory.createInitialState('test-game-1', slots, settings, 'seed-1');
        gameStorage = createFakeGameStorage(gameState.toJSON());

        // Mock WebSocket notifications
        globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK' }) as any);
    });

    describe('processJailTurn', () => {
        it('should return early if player is not in jail', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            const actions: any[] = [];

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            expect(result.stillInJail).toBe(false);
            expect(result.turnEnded).toBe(false);
        });

        it('should use get out of jail card if available', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            gameState.addGetOutOfJailCard(playerSlot);
            const actions: any[] = [];

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            expect(result.stillInJail).toBe(false);
            expect(result.turnEnded).toBe(false);
            expect(gameState.getGetOutOfJailCards(playerSlot)).toBe(0);
            expect(actions.some(a => a.message?.includes('Get Out of Jail Free'))).toBe(true);
        });

        it('should pay fine on last turn if can afford', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);

            // Set jail turns to last allowed turn
            const jailStatus = gameState.getJailStatus(playerSlot);
            if (jailStatus) {
                jailStatus.turns = GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1;
            }

            // Give player enough credits to pay fine
            gameState.addCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
            const actions: any[] = [];

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            expect(result.stillInJail).toBe(false);
            expect(result.turnEnded).toBe(false);
            expect(gameState.isPlayerInJail(playerSlot)).toBe(false);
            expect(actions.some(a => a.message?.includes('pays') && a.message?.includes('credits'))).toBe(true);
        });

        it('should not pay fine if not on last turn', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);

            // Set jail turns to first turn (not last)
            const jailStatus = gameState.getJailStatus(playerSlot);
            if (jailStatus) {
                jailStatus.turns = 0;
            }

            // Give player enough credits to pay fine
            gameState.addCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            // Should have attempted to roll doubles instead
            expect(result.stillInJail).toBe(true);
            expect(result.turnEnded).toBe(true);
        });

        it('should not pay fine if cannot afford', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);

            // Set jail turns to last allowed turn
            const jailStatus = gameState.getJailStatus(playerSlot);
            if (jailStatus) {
                jailStatus.turns = GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1;
            }

            // Don't give player enough credits
            gameState.subtractCredits(playerSlot, gameState.getPlayerCredits(playerSlot) - 10);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            // Should have attempted to roll doubles instead
            expect(result.stillInJail).toBe(true);
            expect(result.turnEnded).toBe(true);
        });

        it('should attempt doubles roll if still in jail', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            expect(result.stillInJail).toBe(true);
            expect(result.turnEnded).toBe(true);
            expect(gameState.getJailStatus(playerSlot)?.turns).toBeGreaterThan(0);
            expect(actions.some(a => a.message?.includes('tries to roll doubles'))).toBe(true);
        });

        it('should escape jail and move when rolling doubles', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            const startPosition = gameState.getPlayerPosition(playerSlot);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 3,
                die2: 3,
                total: 6,
                isDoubles: true
            });

            // Mock LandingHandler to avoid complex dependencies
            vi.spyOn(AiActionExecutor, 'handleNormalLanding').mockResolvedValue(undefined);

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            expect(result.stillInJail).toBe(false);
            expect(result.turnEnded).toBe(true);
            expect(gameState.isPlayerInJail(playerSlot)).toBe(false);
            expect(actions.some(a => a.message?.includes('rolls doubles and escapes'))).toBe(true);
            expect(gameState.state.recentMovementReplays.length).toBeGreaterThan(0);
        });

        it('should handle landing on go-to-prison space after escaping with doubles', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);

            // Set position to just before "go to prison" space (position 30)
            gameState.setPlayerPosition(playerSlot, 25);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 3,
                die2: 2,
                total: 5,
                isDoubles: true
            });

            // Mock wouldPassHyperwarp to return false for simplicity
            vi.spyOn(gameState, 'movePlayer').mockReturnValue(30); // Land on "go to prison" space

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            // Should have escaped jail, but then landed on "go to prison" space
            expect(result.turnEnded).toBe(true);
        });

        it('should increment jail turns when failing to roll doubles', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            const initialTurns = gameState.getJailStatus(playerSlot)?.turns || 0;
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            const newTurns = gameState.getJailStatus(playerSlot)?.turns || 0;
            expect(newTurns).toBe(initialTurns + 1);
            expect(result.stillInJail).toBe(true);
        });

        it('should reset doubles count and mark turn as rolled when failing doubles', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            gameState.state.doublesCount = 2;
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });

            await AiJailHandler.processJailTurn(gameState, playerSlot, playerName, gameId, gameStorage, actions);

            expect(gameState.state.doublesCount).toBe(0);
            expect(gameState.state.hasRolled).toBe(true);
        });

        it('should create movement replay when escaping with doubles', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 4,
                die2: 4,
                total: 8,
                isDoubles: true
            });

            vi.spyOn(AiActionExecutor, 'handleNormalLanding').mockResolvedValue(undefined);

            await AiJailHandler.processJailTurn(gameState, playerSlot, playerName, gameId, gameStorage, actions);

            expect(gameState.state.recentMovementReplays.length).toBeGreaterThan(0);
            const replay = gameState.state.recentMovementReplays[0];
            expect(replay.playerSlotIndex).toBe(playerSlot);
            expect(replay.diceRoll).toBeDefined();
        });

        it('should persist and notify after failed doubles roll', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 2,
                total: 3,
                isDoubles: false
            });

            await AiJailHandler.processJailTurn(gameState, playerSlot, playerName, gameId, gameStorage, actions);

            expect(gameStorage.saveGameStrong).toHaveBeenCalled();
        });

        it('should escape with doubles, store movement replay, and defer persist to processAiTurns', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 5,
                die2: 5,
                total: 10,
                isDoubles: true
            });

            vi.spyOn(AiActionExecutor, 'handleNormalLanding').mockResolvedValue(undefined);

            const result = await AiJailHandler.processJailTurn(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );

            // Successful escape leaves persistence to processAiTurns so clients animate
            // the movement replay instead of jumping to the destination.
            expect(gameStorage.saveGameStrong).not.toHaveBeenCalled();
            expect(result.stillInJail).toBe(false);
            expect(result.turnEnded).toBe(true);
            expect(gameState.isPlayerInJail(playerSlot)).toBe(false);
            expect(gameState.state.recentMovementReplays.length).toBeGreaterThan(0);
            expect(actions.some(a => a.message?.includes('escapes prison'))).toBe(true);
        });

        it('should handle passing hyperwarp when escaping with doubles', async () => {
            const playerSlot = 0;
            const playerName = 'AI 1';
            gameState.putPlayerInJail(playerSlot);

            // Set position to 19 (logical position 39), rolling 1+ will pass Hyperwarp (position 10)
            gameState.setPlayerPosition(playerSlot, 19);
            const actions: any[] = [];

            vi.spyOn(DiceRoller, 'roll').mockReturnValue({
                die1: 1,
                die2: 1,
                total: 2,
                isDoubles: true
            });

            vi.spyOn(AiActionExecutor, 'handleNormalLanding').mockResolvedValue(undefined);

            await AiJailHandler.processJailTurn(gameState, playerSlot, playerName, gameId, gameStorage, actions);

            // Should have handled hyperwarp passing
            expect(actions.some(a => a.message?.includes('Hyperwarp'))).toBe(true);
        });
    });
});
