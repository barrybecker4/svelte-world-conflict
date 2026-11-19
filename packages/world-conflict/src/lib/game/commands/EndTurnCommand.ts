import { Command, type CommandValidationResult } from './Command';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { checkGameEnd } from '#lib/game/mechanics/endGameLogic.js';
import { IncomeCalculator } from '#lib/game/mechanics/IncomeCalculator.js';
import type { GameState, Player } from '#lib/game/state/GameState.js';
import { Temple } from '#lib/game/entities/Temple.js';
import { logger } from 'multiplayer-framework/shared';

export class EndTurnCommand extends Command {
    private income: number = 0;
    private generatedSoldiers: number[] = [];
    public isSimulation: boolean = false;

    constructor(gameState: GameState, player: Player) {
        super(gameState, player);
    }

    validate(): CommandValidationResult {
        const errors: string[] = [];

        const activePlayer = this.gameState.getCurrentPlayer();
        if (!activePlayer || activePlayer.slotIndex !== this.player.slotIndex) {
            errors.push('Not your turn');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    execute(): GameState {
        this.previousState = this.gameState;
        const newState = this.gameState.copy() as GameState;

        const beforeFaith = newState.getPlayerFaith(this.player.slotIndex);

        this.income = IncomeCalculator.calculateIncome(newState, this.player);

        newState.setPlayerFaith(this.player.slotIndex, beforeFaith + this.income);

        this.generateSoldiersAtTemples(newState);

        const players = newState.players;

        const nextSlotIndex = this.getNextActiveSlot(newState.currentPlayerSlot, players, newState);

        // Check if we completed a full round (back to first active slot)
        // If so, increment turn number BEFORE checking game end
        const activeSlots = this.getActiveSlots(players, newState);
        const completedRound = nextSlotIndex === activeSlots[0];
        if (completedRound) {
            newState.state.turnNumber++;
        }

        const gameEndResult = checkGameEnd(newState.toJSON(), newState.players);

        if (gameEndResult.isGameEnded) {
            newState.endResult = gameEndResult.winner;
            if (!this.isSimulation) {
                logger.debug('Game ended:', { reason: gameEndResult.reason, winner: gameEndResult.winner });
            }
            newState.movesRemaining = 0;
            newState.conqueredRegions = [];
            newState.state.eliminatedPlayers = [];
            return newState;
        }

        // Game continues - advance to next player
        newState.currentPlayerSlot = nextSlotIndex;

        // Calculate moves for next player including Air temple bonuses
        const nextPlayer = this.getPlayerBySlot(nextSlotIndex, players);
        const airBonus = nextPlayer ? this.calculateAirBonus(newState, nextPlayer) : 0;

        // Reset turn state
        newState.movesRemaining = GAME_CONSTANTS.BASE_MOVES_PER_TURN + airBonus;
        newState.numBoughtSoldiers = 0;
        newState.conqueredRegions = [];
        newState.state.eliminatedPlayers = []; // Clear elimination events for next turn

        return newState;
    }

    private getNextActiveSlot(currentSlotIndex: number, players: Player[], state: GameState): number {
        const activeSlots = this.getActiveSlots(players, state);
        const currentIndex = activeSlots.indexOf(currentSlotIndex);

        if (currentIndex === -1) {
            throw new Error(
                `Current slot ${currentSlotIndex} not found in active slots: ${JSON.stringify(activeSlots)}`
            );
        }

        const nextIndex = (currentIndex + 1) % activeSlots.length;
        return activeSlots[nextIndex];
    }

    private getActiveSlots(players: Player[], state: GameState): number[] {
        // Filter out eliminated players (players who own 0 regions)
        const activePlayers = players.filter(p => {
            const regionCount = Object.values(state.ownersByRegion).filter(owner => owner === p.slotIndex).length;
            return regionCount > 0;
        });

        return activePlayers.map(p => p.slotIndex).sort((a, b) => a - b);
    }

    private getPlayerBySlot(slotIndex: number, players: Player[]): Player | undefined {
        return players.find(p => p.slotIndex === slotIndex);
    }

    private generateSoldiersAtTemples(state: GameState): void {
        for (const [regionIndex] of Object.entries(state.templesByRegion)) {
            const regionIdx = parseInt(regionIndex);
            if (state.isOwnedBy(regionIdx, this.player)) {
                // Each temple produces exactly 1 soldier after player's turn ends
                state.addSoldiers(regionIdx, 1);
                this.generatedSoldiers.push(regionIdx);
            }
        }
    }

    /**
     * Calculate total Air bonus (extra moves) from all temples owned by a player
     */
    private calculateAirBonus(state: GameState, player: Player): number {
        let totalAirBonus = 0;

        for (const [regionIndex, templeData] of Object.entries(state.templesByRegion)) {
            const regionIdx = parseInt(regionIndex);

            // Check if this temple is owned by the player
            if (state.ownersByRegion[regionIdx] === player.slotIndex) {
                const temple = Temple.deserialize(templeData);
                const airBonus = temple.getAirBonus();
                if (airBonus > 0) {
                    totalAirBonus += airBonus;
                }
            }
        }

        return totalAirBonus;
    }

    serialize(): any {
        return {
            type: 'EndTurnCommand',
            playerId: this.player.slotIndex,
            income: this.income,
            generatedSoldiers: this.generatedSoldiers,
            timestamp: this.timestamp,
            id: this.id
        };
    }
}
