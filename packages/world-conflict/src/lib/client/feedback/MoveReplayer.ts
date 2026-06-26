import { BattleAnimationSystem } from '$lib/client/rendering/BattleAnimationSystem';
import { MoveDetector } from './MoveDetector';
import type { DetectedMove } from './MoveDetector';
import { FeedbackPlayer } from './FeedbackPlayer';
import { BattleReplayCoordinator } from './BattleReplayCoordinator';
import { animationQueue } from './TaskQueue';
import { delay, dispatchGameEvent, waitForNextFrame } from './utils';
import {
    applyMoveToState as applyMoveToStateImpl,
    cloneState,
    stripAnimationFlagsFromState,
    transferSoldiers
} from './moveStateApplier';
import type { GameStateData, MoveMetadata } from '$lib/game/entities/gameTypes';
import type { WorldConflictAction } from '$lib/game/actions/types';
import { TEMPLE_UPGRADES_BY_NAME } from '$lib/game/constants/templeUpgradeDefinitions';

/**
 * Orchestrates replay of other players' moves with audio and visual feedback
 *
 * Coordinates three specialized components:
 * - MoveDetector: Detects what changed between game states (fallback)
 * - FeedbackPlayer: Plays simple audio/visual feedback
 * - BattleReplayCoordinator: Handles complex battle animations
 *
 * Uses TaskQueue for guaranteed sequential execution of animations
 */
/** Unique ID for soldiers added during replay (negative to avoid collision with server IDs) */
let nextReplaySoldierId = -1;

export class MoveReplayer {
    private moveDetector: MoveDetector;
    private feedbackPlayer: FeedbackPlayer;
    private battleCoordinator: BattleReplayCoordinator;

    constructor() {
        this.moveDetector = new MoveDetector();
        this.feedbackPlayer = new FeedbackPlayer();
        this.battleCoordinator = new BattleReplayCoordinator(this.feedbackPlayer);
    }

    /**
     * Set the battle animation system for playing battle sequences
     */
    setBattleAnimationSystem(system: BattleAnimationSystem): void {
        this.battleCoordinator.setBattleAnimationSystem(system);
    }

    /**
     * Replay a single authoritative action (action-sync observers).
     */
    async replayAction(
        previousState: GameStateData,
        newState: GameStateData,
        action: WorldConflictAction
    ): Promise<void> {
        if (action.type === 'endTurn') return;

        const metadata = actionToMoveMetadata(action);
        if (!metadata) return;

        const regions = (newState.regions || []) as unknown[];
        const move = this.constructMoveFromMetadata(metadata, newState, previousState);
        if (action.type === 'armyMove' && action.presentation?.attackSequence?.length) {
            move.attackSequence = action.presentation.attackSequence;
            move.regions = regions;
        }

        await this.playMovesSequentially([move], regions, previousState, newState);
    }

    /**
     * Uses TaskQueue to ensure moves play sequentially without overlap
     */
    async replayMoves(newState: GameStateData, previousState: GameStateData | null): Promise<void> {
        if (!previousState) return;

        if (
            newState.turnNumber === previousState.turnNumber &&
            newState.currentPlayerSlot === previousState.currentPlayerSlot
        ) {
            return;
        }

        const regions = (newState.regions || []) as unknown[];
        const moves = this.extractMoves(newState, previousState, regions);

        if (moves.length === 0) return;

        await this.playMovesSequentially(moves, regions, previousState, newState);
    }

    /**
     * Replay moves with one banner + that player's moves for each player in order.
     * Use when multiple AI turns were batched (e.g. after reconnect + end turn).
     * Uses extractMoves so server-provided turnMoves/attackSequence are used for battle replay.
     */
    async replayMovesGroupedByPlayer(
        newState: GameStateData,
        previousState: GameStateData,
        playerSlotsInOrder: number[],
        onBeforePlayer: (slot: number) => Promise<void>,
        onAfterPlayer?: (slot: number) => void,
        replayMoves?: MoveMetadata[]
    ): Promise<void> {
        if (
            newState.turnNumber === previousState.turnNumber &&
            newState.currentPlayerSlot === previousState.currentPlayerSlot
        ) {
            return;
        }
        const regions = (newState.regions || []) as unknown[];
        const moves =
            replayMoves && replayMoves.length > 0
                ? this.movesFromMetadata(replayMoves, newState, previousState, regions)
                : this.extractMoves(newState, previousState, regions);
        if (moves.length === 0 || playerSlotsInOrder.length === 0) return;

        const slotPerMove = this.attributeMovesToPlayers(moves, previousState);
        let runningState = cloneState(previousState);

        for (const slot of playerSlotsInOrder) {
            const movesForSlot = moves.filter((_, i) => slotPerMove[i] === slot);
            if (movesForSlot.length === 0) continue;
            await onBeforePlayer(slot);
            runningState = await this.playMovesSubset(movesForSlot, regions, runningState, newState);
            onAfterPlayer?.(slot);
        }
    }

    /**
     * Which player slot made each move (same order as moves). Uses state-diff attribution.
     */
    private attributeMovesToPlayers(moves: DetectedMove[], previousState: GameStateData): (number | undefined)[] {
        const result: (number | undefined)[] = [];
        let state = cloneState(previousState);
        for (const move of moves) {
            result.push(this.getActorSlot(move, state));
            state = applyMoveToStateImpl(state, move, () => 0);
        }
        return result;
    }

    private getActorSlot(move: DetectedMove, state: GameStateData): number | undefined {
        if (move.type === 'conquest' && move.newOwner !== undefined) return move.newOwner;
        if ((move.type === 'movement' || move.type === 'failed_attack') && move.sourceRegion !== undefined) {
            return state.ownersByRegion?.[move.sourceRegion];
        }
        if ((move.type === 'recruitment' || move.type === 'upgrade') && move.regionIndex !== undefined) {
            return state.ownersByRegion?.[move.regionIndex];
        }
        return undefined;
    }

    /**
     * Play a subset of moves and return the animation state after (for chaining per-player replays).
     */
    private async playMovesSubset(
        moves: DetectedMove[],
        regions: unknown[],
        previousState: GameStateData,
        finalState: GameStateData
    ): Promise<GameStateData> {
        const upgradeCount = moves.filter(m => m.type === 'upgrade').length;
        const maxUpgrades = 4;
        if (upgradeCount > maxUpgrades) {
            throw new Error(
                `Replay has ${upgradeCount} upgrade moves (max ${maxUpgrades}). Possible duplicate WebSocket messages or process-ai called multiple times.`
            );
        }

        let currentAnimationState = cloneState(previousState);

        for (const move of moves) {
            const stateForThisMove = cloneState(currentAnimationState);
            this.attachConquestContext(move, stateForThisMove, finalState, regions);

            if (move.type === 'upgrade') {
                const stateWithUpgrade = cloneState(currentAnimationState);
                const temple = finalState.templesByRegion?.[move.regionIndex];
                if (temple) {
                    stateWithUpgrade.templesByRegion = {
                        ...stateWithUpgrade.templesByRegion,
                        [move.regionIndex]: { ...temple }
                    };
                }
                dispatchGameEvent('battleStateUpdate', { gameState: stateWithUpgrade });
                currentAnimationState = stateWithUpgrade;
                await waitForNextFrame();
            }

            let stateAfterMove: GameStateData | undefined;
            if (move.type !== 'upgrade') {
                stateAfterMove = applyMoveToStateImpl(currentAnimationState, move, () => nextReplaySoldierId--);
                this.ensureConquestOrMovementApplied(stateAfterMove, move, currentAnimationState, finalState);
                stripAnimationFlagsFromState(stateAfterMove);
            }

            await animationQueue.enqueue(0, async () => {
                await this.playMoveWithFeedback(move, regions, stateForThisMove, stateAfterMove);
            });

            if (move.type !== 'upgrade' && stateAfterMove) {
                currentAnimationState = stateAfterMove;
                dispatchGameEvent('battleStateUpdate', { gameState: currentAnimationState });
            }

            await waitForNextFrame();
            if (move.type === 'recruitment') {
                await delay(150);
            }
        }

        return currentAnimationState;
    }

    /**
     * Extract moves from game state update (state-diff fallback).
     */
    private extractMoves(newState: GameStateData, previousState: GameStateData, regions: unknown[]): DetectedMove[] {
        return this.extractFromStateDiff(newState, previousState, undefined, regions);
    }

    private movesFromMetadata(
        moveMetadata: MoveMetadata[],
        newState: GameStateData,
        previousState: GameStateData,
        regions: unknown[]
    ): DetectedMove[] {
        return this.extractFromTurnMoves(moveMetadata, newState, previousState, regions);
    }

    /**
     * Extract moves from server-provided turnMoves array
     */
    private extractFromTurnMoves(
        turnMoves: MoveMetadata[],
        newState: GameStateData,
        previousState: GameStateData,
        regions: unknown[]
    ): DetectedMove[] {
        const moves = turnMoves.map(move => this.constructMoveFromMetadata(move, newState, previousState));

        // Attach attack sequences from individual moves
        turnMoves.forEach((turnMove, index) => {
            if (turnMove.attackSequence && moves[index]) {
                moves[index].attackSequence = turnMove.attackSequence;
                moves[index].regions = regions;
            }
        });

        return moves;
    }

    /**
     * Extract moves by detecting state differences (legacy fallback)
     */
    private extractFromStateDiff(
        newState: GameStateData,
        previousState: GameStateData,
        attackSequence: unknown[] | undefined,
        regions: unknown[]
    ): DetectedMove[] {
        const moves = this.moveDetector.detectMoves(newState, previousState);

        if (attackSequence && moves.length > 0) {
            this.attachAttackSequenceToConquest(moves, attackSequence, regions);
        }

        return moves;
    }

    /**
     * Attach attack sequence to a conquest or failed_attack move.
     * When there are multiple moves (e.g. state-diff), the state's attackSequence is from the
     * last move, so attach to the LAST battle move so that battle replays correctly.
     */
    private attachAttackSequenceToConquest(moves: DetectedMove[], attackSequence: unknown[], regions: unknown[]): void {
        const battleMoves = moves.filter(m => m.type === 'conquest' || m.type === 'failed_attack');
        const battleMove = battleMoves.length > 0 ? battleMoves[battleMoves.length - 1] : null;
        if (battleMove) {
            battleMove.attackSequence = attackSequence;
            battleMove.regions = regions;
        }
    }

    /**
     * Play moves sequentially, updating animation state between each
     */
    private async playMovesSequentially(
        moves: DetectedMove[],
        regions: unknown[],
        previousState: GameStateData,
        finalState: GameStateData
    ): Promise<void> {
        const upgradeCount = moves.filter(m => m.type === 'upgrade').length;
        const maxUpgrades = 4; // 2 temples × 2 levels each; more indicates duplicate updates or server bug
        if (upgradeCount > maxUpgrades) {
            throw new Error(
                `Replay has ${upgradeCount} upgrade moves (max ${maxUpgrades}). Possible duplicate WebSocket messages or process-ai called multiple times.`
            );
        }

        let currentAnimationState = cloneState(previousState);

        for (const move of moves) {
            const stateForThisMove = cloneState(currentAnimationState);

            this.attachConquestContext(move, stateForThisMove, finalState, regions);

            if (move.type === 'upgrade') {
                // Show upgraded temple before glow: apply temple from final state so the temple
                // is colored/upgraded when the upgrade highlight plays
                const stateWithUpgrade = cloneState(currentAnimationState);
                const temple = finalState.templesByRegion?.[move.regionIndex];
                if (temple) {
                    stateWithUpgrade.templesByRegion = {
                        ...stateWithUpgrade.templesByRegion,
                        [move.regionIndex]: { ...temple }
                    };
                }
                dispatchGameEvent('battleStateUpdate', { gameState: stateWithUpgrade });
                currentAnimationState = stateWithUpgrade;
                await waitForNextFrame();
            }

            let stateAfterMove: GameStateData | undefined;
            if (move.type !== 'upgrade') {
                stateAfterMove = applyMoveToStateImpl(currentAnimationState, move, () => nextReplaySoldierId--);
                this.ensureConquestOrMovementApplied(stateAfterMove, move, currentAnimationState, finalState);
                stripAnimationFlagsFromState(stateAfterMove);
            }

            await animationQueue.enqueue(0, async () => {
                await this.playMoveWithFeedback(move, regions, stateForThisMove, stateAfterMove);
            });

            if (move.type !== 'upgrade' && stateAfterMove) {
                currentAnimationState = stateAfterMove;
                dispatchGameEvent('battleStateUpdate', {
                    gameState: currentAnimationState
                });
            }

            // Allow UI to paint this state before playing the next move (preserves action order)
            await waitForNextFrame();
            // Brief pause after recruitment so the newly added soldier is visible before next action
            if (move.type === 'recruitment') {
                await delay(150);
            }
        }
    }

    /**
     * Ensure conquest/movement is applied to state so we never dispatch "soldiers still at source".
     * If the transfer did not happen (e.g. sourceRegion was missing on first AI turn), infer source
     * and transfer now so the UI never shows soldiers moving back.
     */
    private ensureConquestOrMovementApplied(
        stateAfterMove: GameStateData,
        move: DetectedMove,
        stateBeforeMove: GameStateData,
        finalState: GameStateData
    ): void {
        if (move.type !== 'conquest' && move.type !== 'movement') return;
        const targetRegion = move.regionIndex;
        const soldierCount = move.soldierCount ?? 0;
        if (soldierCount <= 0) return;
        const targetCount = (stateAfterMove.soldiersByRegion?.[targetRegion] || []).length;
        if (targetCount >= soldierCount) return;
        const sourceRegion =
            move.sourceRegion ?? this.inferSourceRegion(stateBeforeMove, finalState, targetRegion, move.newOwner);
        if (sourceRegion === undefined || !stateAfterMove.soldiersByRegion) return;
        transferSoldiers(stateAfterMove, sourceRegion, targetRegion, soldierCount);
        if (move.type === 'conquest' && move.newOwner !== undefined) {
            stateAfterMove.ownersByRegion = {
                ...stateAfterMove.ownersByRegion,
                [targetRegion]: move.newOwner
            };
        }
    }

    /**
     * Attach context needed for conquest and failed_attack animations
     */
    private attachConquestContext(
        move: DetectedMove,
        previousGameState: GameStateData,
        finalGameState: GameStateData,
        regions: unknown[]
    ): void {
        if (move.type === 'conquest' || move.type === 'failed_attack') {
            move.previousGameState = previousGameState;
            move.finalGameState = finalGameState;
            move.regions = regions;
        }
    }

    /**
     * Construct a DetectedMove from server-provided move metadata
     */
    constructMoveFromMetadata(
        moveData: MoveMetadata,
        newState: GameStateData,
        previousState: GameStateData
    ): DetectedMove {
        switch (moveData.type) {
            case 'army_move':
                return this.constructArmyMove(moveData, newState, previousState);
            case 'recruit':
                return {
                    type: 'recruitment',
                    regionIndex: moveData.targetRegion!
                };
            case 'upgrade':
                return { type: 'upgrade', regionIndex: moveData.targetRegion! };
            default:
                throw new Error(`Unknown move type: ${moveData.type}`);
        }
    }

    /**
     * Infer source region when metadata omits it (avoids "soldiers move back" glitch:
     * without source we never transfer in applyMoveToState, so we'd dispatch soldiers still at source).
     */
    private inferSourceRegion(
        previousState: GameStateData,
        newState: GameStateData,
        targetRegion: number,
        expectedOwner: number | undefined
    ): number | undefined {
        if (expectedOwner === undefined) return undefined;
        const regions = newState.regions || [];
        const targetRegionData = regions.find((r: { index: number }) => r.index === targetRegion);
        if (!targetRegionData?.neighbors) return undefined;
        const prevSoldiers = previousState.soldiersByRegion || {};
        const newSoldiers = newState.soldiersByRegion || {};
        const newOwners = newState.ownersByRegion || {};
        const oldOwners = previousState.ownersByRegion || {};
        for (const neighborIndex of targetRegionData.neighbors) {
            const oldCount = (prevSoldiers[neighborIndex] || []).length;
            const newCount = (newSoldiers[neighborIndex] || []).length;
            const owner = newOwners[neighborIndex];
            const oldOwner = oldOwners[neighborIndex];
            if (newCount < oldCount && owner !== undefined && owner === oldOwner && owner === expectedOwner) {
                return neighborIndex;
            }
        }
        return undefined;
    }

    /**
     * Construct army move or conquest from metadata
     */
    private constructArmyMove(
        moveData: MoveMetadata,
        newState: GameStateData,
        previousState: GameStateData
    ): DetectedMove {
        const targetRegion = moveData.targetRegion!;
        const previousOwner = previousState.ownersByRegion?.[targetRegion];
        const newOwner = newState.ownersByRegion?.[targetRegion];
        const wasConquest = previousOwner !== newOwner;
        const oldCount = (previousState.soldiersByRegion?.[targetRegion] || []).length;
        const newCount = (newState.soldiersByRegion?.[targetRegion] || []).length;
        const expectedOwner = wasConquest ? newOwner : newOwner;
        const sourceRegion =
            moveData.sourceRegion ?? this.inferSourceRegion(previousState, newState, targetRegion, expectedOwner);
        const soldierCount = moveData.soldierCount ?? (newCount > oldCount ? newCount - oldCount : 0);

        const baseMove = {
            regionIndex: targetRegion,
            sourceRegion,
            soldierCount
        };

        if (wasConquest) {
            return {
                ...baseMove,
                type: 'conquest',
                oldOwner: previousOwner,
                newOwner: newOwner,
                oldCount,
                newCount
            };
        }

        // Check if this was a failed attack (retreat) by looking at the attack sequence
        const attackSequence = moveData.attackSequence as { isRetreat?: boolean }[] | undefined;
        if (attackSequence && attackSequence.some(event => event.isRetreat === true)) {
            return {
                ...baseMove,
                type: 'failed_attack',
                targetRegion: targetRegion,
                oldOwner: previousOwner,
                attackSequence: attackSequence
            };
        }

        return { ...baseMove, type: 'movement' };
    }

    /**
     * Apply a move to the animation state to prepare for the next move's animation.
     * Simulates what the move did so subsequent animations start from correct positions.
     */
    applyMoveToState(state: GameStateData, move: DetectedMove): GameStateData {
        return applyMoveToStateImpl(state, move, () => nextReplaySoldierId--);
    }

    /**
     * Play a single move with sound and visual feedback.
     * After animation, dispatch stateAfterMove so the map shows the correct result.
     */
    private async playMoveWithFeedback(
        move: DetectedMove,
        regions: unknown[],
        previousState: GameStateData,
        stateAfterMove?: GameStateData
    ): Promise<void> {
        switch (move.type) {
            case 'conquest':
                await this.battleCoordinator.playConquest(move, regions);
                if (stateAfterMove) {
                    dispatchGameEvent('battleStateUpdate', { gameState: stateAfterMove });
                }
                break;
            case 'failed_attack':
                await this.battleCoordinator.playFailedAttack(move, regions);
                break;
            case 'movement':
                await this.feedbackPlayer.playMovement(move, previousState);
                if (stateAfterMove) {
                    dispatchGameEvent('battleStateUpdate', { gameState: stateAfterMove });
                }
                break;
            case 'recruitment':
                await this.feedbackPlayer.playRecruitment(move);
                break;
            case 'upgrade':
                await this.feedbackPlayer.playUpgrade(move);
                break;
        }
    }
}

function actionToMoveMetadata(action: WorldConflictAction): MoveMetadata | null {
    switch (action.type) {
        case 'armyMove':
            return {
                type: 'army_move',
                sourceRegion: action.source,
                targetRegion: action.destination,
                soldierCount: action.count
            };
        case 'build':
            return {
                type:
                    action.upgradeIndex === TEMPLE_UPGRADES_BY_NAME.SOLDIER.index ? 'recruit' : 'upgrade',
                targetRegion: action.regionIndex
            };
        case 'endTurn':
            return { type: 'end_turn' };
        default:
            return null;
    }
}
