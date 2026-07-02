import { Command, type CommandValidationResult } from './Command';
import { AttackSequenceGenerator, type AttackEvent } from '$lib/game/mechanics/AttackSequenceGenerator';
import type { GameState, Player, Region, Soldier } from '$lib/game/state/GameState';
import { PlayerEliminationService } from '$lib/game/mechanics/PlayerEliminationService';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';

export class ArmyMoveCommand extends Command {
    public source: number;
    public destination: number;
    public count: number;
    declare public attackSequence?: AttackEvent[];

    constructor(gameState: GameState, player: Player, source: number, destination: number, count: number) {
        super(gameState, player);
        this.source = source;
        this.destination = destination;
        this.count = count;
    }

    validate(): CommandValidationResult {
        const errors: string[] = [];

        if (!this.gameState.isOwnedBy(this.source, this.player)) {
            errors.push("You don't own the source region");
        }

        const availableSoldiers = this.gameState.soldierCount(this.source);
        if (this.count > availableSoldiers) {
            errors.push(`Only ${availableSoldiers} soldiers available`);
        }

        if (availableSoldiers - this.count < 1) {
            errors.push('Must leave at least 1 soldier in source region');
        }

        // Check if regions are neighbors (requires regions data)
        const regions = this.gameState.regions;
        const sourceRegion = regions.find((r: Region) => r.index === this.source);
        if (sourceRegion && !sourceRegion.neighbors.includes(this.destination)) {
            errors.push('Destination must be a neighboring region');
        }

        if (this.gameState.conqueredRegions?.includes(this.source)) {
            errors.push('Armies that conquered a region cannot move again this turn');
        }

        if (this.gameState.movesRemaining <= 0) {
            errors.push('No moves remaining');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    execute(): GameState {
        this.previousState = this.gameState.copy() as GameState;
        const newState = this.gameState.copy() as GameState;
        const players = newState.players;

        const targetSoldiers = newState.soldiersAtRegion(this.destination);
        const targetOwner = newState.owner(this.destination);

        // Generate attack sequence for any region with defenders that we don't own
        const needsCombat =
            targetSoldiers.length > 0 && (targetOwner === undefined || targetOwner !== this.player.slotIndex);

        if (needsCombat) {
            const generator = new AttackSequenceGenerator(
                {
                    source: this.source,
                    destination: this.destination,
                    count: this.count
                },
                newState.rng,
                this.isSimulation
            );
            this.attackSequence = generator.createAttackSequenceIfFight(newState, players);
        }

        this.executeMoveLogic(newState);
        return newState;
    }

    private executeMoveLogic(state: GameState): void {
        const fromList = state.soldiersAtRegion(this.source);
        const toList = state.soldiersAtRegion(this.destination);
        const initialSourceCount = fromList.length;
        const wasEnemyRegion = !state.isOwnedBy(this.destination, this.player) && toList.length > 0;
        const wasNeutralRegion = !state.isOwnedBy(this.destination, this.player) && toList.length === 0;
        const previousOwner = wasEnemyRegion ? state.owner(this.destination) : undefined;

        if (this.attackSequence && this.attackSequence.length > 0) {
            this.handleCombatResult(state, fromList, toList, previousOwner);
        } else {
            this.transferSoldiers(state, fromList, toList, this.count);
        }

        if (this.didAttackersRetreat()) {
            state.movesRemaining = Math.max(0, state.movesRemaining - 1);
            return;
        }

        const conqueredRegion = (wasEnemyRegion && toList.length === 0) || wasNeutralRegion;
        if (conqueredRegion) {
            this.applyConquestEffects(
                state,
                fromList,
                toList,
                initialSourceCount,
                wasEnemyRegion,
                wasNeutralRegion,
                previousOwner
            );
        }

        state.movesRemaining = Math.max(0, state.movesRemaining - 1);
    }

    private applyConquestEffects(
        state: GameState,
        fromList: Soldier[],
        toList: Soldier[],
        initialSourceCount: number,
        wasEnemyRegion: boolean,
        wasNeutralRegion: boolean,
        previousOwner: number | undefined
    ): void {
        state.setOwner(this.destination, this.player);

        if (previousOwner !== undefined && wasEnemyRegion) {
            this.checkPlayerElimination(state, previousOwner);
        }

        if (
            (wasEnemyRegion || wasNeutralRegion) &&
            fromList.length > 0 &&
            this.attackSequence &&
            this.attackSequence.length > 0
        ) {
            const stayedHomeCount = initialSourceCount - this.count;
            const survivingAttackersToMove = fromList.length - stayedHomeCount;
            const attackersToMove = Math.max(0, Math.min(survivingAttackersToMove, fromList.length));
            this.transferSoldiers(state, fromList, toList, attackersToMove);
        }

        this.removeTempleUpgrade(state, this.destination);

        if (!state.conqueredRegions) {
            state.conqueredRegions = [];
        }
        state.conqueredRegions.push(this.destination);
    }

    /**
     * Check if the attack sequence indicates a retreat
     */
    private didAttackersRetreat(): boolean {
        if (!this.attackSequence || this.attackSequence.length === 0) {
            return false;
        }
        // Check if any event in the sequence has isRetreat flag
        return this.attackSequence.some(event => event.isRetreat === true);
    }

    /**
     * Check if a player has been eliminated (owns 0 regions)
     */
    private checkPlayerElimination(state: GameState, playerSlotIndex: number): void {
        const gameStateData = state.toJSON();

        if (PlayerEliminationService.isPlayerEliminated(gameStateData, playerSlotIndex)) {
            if (!state.state.eliminatedPlayers) {
                state.state.eliminatedPlayers = [];
            }
            if (!state.state.eliminatedPlayers.includes(playerSlotIndex)) {
                state.state.eliminatedPlayers.push(playerSlotIndex);
            }
        }
    }

    /**
     * Remove temple upgrade from a conquered region
     * Resets the temple back to basic (no upgrade, level 0)
     */
    private removeTempleUpgrade(state: GameState, regionIndex: number): void {
        const temple = state.state.templesByRegion[regionIndex];

        if (temple && temple.upgradeIndex !== undefined) {
            const basicTemple = {
                regionIndex: regionIndex,
                upgradeIndex: undefined,
                level: 0
            };

            // Replace the entire templesByRegion object to ensure Svelte reactivity
            state.state.templesByRegion = {
                ...state.state.templesByRegion,
                [regionIndex]: basicTemple
            };
        }
    }

    // Apply attack sequence results and award combat faith
    private handleCombatResult(
        state: GameState,
        fromList: Soldier[],
        toList: Soldier[],
        defenderSlotIndex: number | undefined
    ): void {
        if (!this.attackSequence) return;

        // Track total defender casualties for faith rewards
        let totalDefenderCasualties = 0;

        // Apply combat results from attack sequence
        for (const event of this.attackSequence) {
            if (event.attackerCasualties && event.attackerCasualties > 0) {
                for (let i = 0; i < event.attackerCasualties && fromList.length > 0; i++) {
                    fromList.pop();
                }
            }

            if (event.defenderCasualties && event.defenderCasualties > 0) {
                totalDefenderCasualties += event.defenderCasualties;
                for (let i = 0; i < event.defenderCasualties && toList.length > 0; i++) {
                    toList.pop();
                }
            }
        }

        // Award combat faith based on defender casualties
        if (totalDefenderCasualties > 0) {
            const attackerFaith = totalDefenderCasualties * GAME_CONSTANTS.FAITH_PER_DEFENDER_KILLED;
            const defenderFaith = totalDefenderCasualties * GAME_CONSTANTS.FAITH_PER_DEFENDER_DEATH;

            // Attacker earns faith for each defender killed
            const currentAttackerFaith = state.getPlayerFaith(this.player.slotIndex);
            state.setPlayerFaith(this.player.slotIndex, currentAttackerFaith + attackerFaith);

            // Defender earns faith for each soldier lost defending (only if owned by a player, not neutral)
            if (defenderSlotIndex !== undefined) {
                const currentDefenderFaith = state.getPlayerFaith(defenderSlotIndex);
                state.setPlayerFaith(defenderSlotIndex, currentDefenderFaith + defenderFaith);
            }
        }
    }

    private transferSoldiers(state: GameState, fromList: Soldier[], toList: Soldier[], count: number): void {
        const actualCount = Math.min(count, fromList.length);
        for (let i = 0; i < actualCount; i++) {
            const soldier = fromList.pop();
            if (soldier) {
                toList.push(soldier);
            }
        }
    }

    serialize(): any {
        return {
            type: 'ArmyMoveCommand',
            playerId: this.player.slotIndex,
            source: this.source,
            destination: this.destination,
            count: this.count,
            timestamp: this.timestamp,
            id: this.id,
            attackSequence: this.attackSequence
        };
    }
}
