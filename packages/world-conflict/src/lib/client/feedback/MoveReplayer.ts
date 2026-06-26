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
import { reduceWorldConflict } from '$lib/game/actions/reduce';
import { TEMPLE_UPGRADES_BY_NAME } from '$lib/game/constants/templeUpgradeDefinitions';

/** One replay step with authoritative before/after snapshots for that move only. */
export type MoveWithStates = {
    move: DetectedMove;
    before: GameStateData;
    after: GameStateData;
};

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
        const move = this.reconcileArmyMoveForReplay(metadata, previousState, newState, action);
        move.regions = regions;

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
        const moveStates =
            replayMoves && replayMoves.length > 0
                ? this.buildMovesWithStatesFromMetadata(previousState, replayMoves)
                : this.buildMovesWithStatesFromStateDiff(previousState, newState, regions);
        if (moveStates.length === 0 || playerSlotsInOrder.length === 0) return;

        for (const slot of playerSlotsInOrder) {
            const movesForSlot = moveStates.filter(
                ms => this.getActorSlot(ms.move, ms.before) === slot
            );
            if (movesForSlot.length === 0) continue;
            await onBeforePlayer(slot);
            await this.playMovesWithStates(movesForSlot, regions);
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
                stateAfterMove = this.resolveStateAfterMove(move, currentAnimationState, finalState);
            }

            await animationQueue.enqueue(0, async () => {
                await this.playMoveWithFeedback(move, regions, stateForThisMove, stateAfterMove);
            });

            if (move.type !== 'upgrade' && stateAfterMove) {
                currentAnimationState = cloneState(stateAfterMove);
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
        const moves = turnMoves.map(turnMove => {
            let detected = this.constructMoveFromMetadata(turnMove, newState, previousState);
            if (turnMove.attackSequence) {
                detected.attackSequence = turnMove.attackSequence;
            }
            if (turnMove.type === 'army_move') {
                detected = this.reconcileDetectedArmyMove(
                    detected,
                    previousState,
                    newState,
                    turnMove.sourceRegion,
                    turnMove.targetRegion
                );
            }
            return detected;
        });

        // Attach regions for battle replay
        moves.forEach(detected => {
            if (detected.attackSequence) {
                detected.regions = regions;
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
                stateAfterMove = this.resolveStateAfterMove(move, currentAnimationState, finalState);
            }

            await animationQueue.enqueue(0, async () => {
                await this.playMoveWithFeedback(move, regions, stateForThisMove, stateAfterMove);
            });

            if (move.type !== 'upgrade' && stateAfterMove) {
                currentAnimationState = cloneState(stateAfterMove);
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
     * Post-animation state for replay: battles use authoritative server state so observers
     * never infer the wrong outcome from animation helpers.
     */
    private resolveStateAfterMove(
        move: DetectedMove,
        currentAnimationState: GameStateData,
        finalState: GameStateData
    ): GameStateData {
        const usedBattle =
            move.type === 'failed_attack' ||
            move.type === 'conquest' ||
            (move.attackSequence?.length ?? 0) > 0;

        if (usedBattle) {
            const authoritative = cloneState(finalState);
            stripAnimationFlagsFromState(authoritative);
            return authoritative;
        }

        const stateAfterMove = applyMoveToStateImpl(currentAnimationState, move, () => nextReplaySoldierId--);
        this.ensureConquestOrMovementApplied(stateAfterMove, move, currentAnimationState, finalState);
        stripAnimationFlagsFromState(stateAfterMove);
        return stateAfterMove;
    }

    /**
     * Classify an army move for action-sync replay using authoritative before/after state
     * and the server-provided attack sequence.
     */
    reconcileArmyMoveForReplay(
        metadata: MoveMetadata,
        previousState: GameStateData,
        newState: GameStateData,
        action: WorldConflictAction
    ): DetectedMove {
        let move = this.constructMoveFromMetadata(metadata, newState, previousState);
        if (action.type === 'armyMove' && action.presentation?.attackSequence?.length) {
            move.attackSequence = action.presentation.attackSequence;
        }
        const source =
            action.type === 'armyMove' ? action.source : move.sourceRegion;
        const target =
            action.type === 'armyMove' ? action.destination : move.regionIndex;
        return this.reconcileDetectedArmyMove(move, previousState, newState, source, target);
    }

    private reconcileDetectedArmyMove(
        move: DetectedMove,
        previousState: GameStateData,
        newState: GameStateData,
        sourceRegion?: number,
        targetRegion?: number
    ): DetectedMove {
        const target = targetRegion ?? move.regionIndex;
        const source = sourceRegion ?? move.sourceRegion;
        if (target === undefined) return move;

        const previousOwner = previousState.ownersByRegion?.[target];
        const newOwner = newState.ownersByRegion?.[target];
        const oldCount = (previousState.soldiersByRegion?.[target] || []).length;
        const newCount = (newState.soldiersByRegion?.[target] || []).length;
        const attackerOwner = source !== undefined ? previousState.ownersByRegion?.[source] : undefined;

        if (previousOwner !== newOwner) {
            return {
                ...move,
                type: 'conquest',
                regionIndex: target,
                sourceRegion: source,
                oldOwner: previousOwner,
                newOwner,
                oldCount,
                newCount,
                soldierCount: move.soldierCount ?? (newCount > oldCount ? newCount - oldCount : 0)
            };
        }

        const attackSequence = move.attackSequence;
        const hasCombatSequence = (attackSequence?.length ?? 0) > 0;
        const isRetreat = hasCombatSequence && attackSequence!.some(event => event.isRetreat === true);
        const isDefended =
            hasCombatSequence &&
            attackSequence!.some(event =>
                event.floatingText?.some(ft => ft.text === 'Defended!' || ft.text === 'Retreat!')
            );
        const defendersHeld = oldCount > newCount && newCount > 0;
        const wasAttack =
            attackerOwner !== undefined &&
            (newOwner === undefined || attackerOwner !== newOwner) &&
            (hasCombatSequence || defendersHeld);

        if (wasAttack && (isRetreat || isDefended || defendersHeld)) {
            return {
                ...move,
                type: 'failed_attack',
                regionIndex: source ?? move.regionIndex,
                sourceRegion: source,
                targetRegion: target,
                oldOwner: newOwner,
                oldCount,
                newCount,
                soldierCount:
                    move.soldierCount ??
                    (source !== undefined
                        ? (previousState.soldiersByRegion?.[source] || []).length -
                          (newState.soldiersByRegion?.[source] || []).length
                        : 0)
            };
        }

        return move;
    }

    /**
     * Build per-move before/after snapshots by replaying metadata through the same reducer as the server.
     */
    buildMovesWithStatesFromMetadata(
        baseline: GameStateData,
        metadata: MoveMetadata[]
    ): MoveWithStates[] {
        const regions = (baseline.regions || []) as unknown[];
        let running = cloneState(baseline);
        const result: MoveWithStates[] = [];

        for (const meta of metadata) {
            if (meta.type === 'end_turn') continue;

            const before = cloneState(running);
            const slot = this.inferActingSlot(meta, before);
            const action = this.metadataToWorldConflictAction(meta, slot);
            if (!action) continue;

            try {
                reduceWorldConflict(running, action);
            } catch {
                continue;
            }
            const after = cloneState(running);

            let detected = this.constructMoveFromMetadata(meta, after, before);
            if (meta.attackSequence?.length) {
                detected.attackSequence = meta.attackSequence;
                detected.regions = regions;
            }
            if (meta.type === 'army_move') {
                detected = this.reconcileDetectedArmyMove(
                    detected,
                    before,
                    after,
                    meta.sourceRegion,
                    meta.targetRegion
                );
            }

            result.push({ move: detected, before, after });
        }

        return result;
    }

    private buildMovesWithStatesFromStateDiff(
        previousState: GameStateData,
        newState: GameStateData,
        regions: unknown[]
    ): MoveWithStates[] {
        const moves = this.moveDetector.detectMoves(newState, previousState);
        let running = cloneState(previousState);
        const result: MoveWithStates[] = [];

        for (const move of moves) {
            const before = cloneState(running);
            const after = applyMoveToStateImpl(running, move, () => nextReplaySoldierId--);
            this.ensureConquestOrMovementApplied(after, move, before, newState);
            stripAnimationFlagsFromState(after);
            move.regions = regions;
            result.push({ move, before, after: cloneState(after) });
            running = after;
        }

        return result;
    }

    /**
     * Play moves that each carry authoritative before/after snapshots (AI batch or reducer replay).
     */
    private async playMovesWithStates(
        moveStates: MoveWithStates[],
        regions: unknown[]
    ): Promise<GameStateData> {
        let currentAnimationState = moveStates[0]?.before ?? cloneState({} as GameStateData);

        for (const { move, before, after } of moveStates) {
            currentAnimationState = cloneState(before);
            const stateForThisMove = cloneState(before);
            this.attachConquestContext(move, stateForThisMove, after, regions);

            if (move.type === 'upgrade') {
                const stateWithUpgrade = cloneState(before);
                const temple = after.templesByRegion?.[move.regionIndex];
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

            const stateAfterMove =
                move.type === 'upgrade' ? undefined : this.resolveStateAfterMove(move, before, after);

            await animationQueue.enqueue(0, async () => {
                await this.playMoveWithFeedback(move, regions, stateForThisMove, stateAfterMove);
            });

            if (move.type !== 'upgrade' && stateAfterMove) {
                currentAnimationState = cloneState(stateAfterMove);
                dispatchGameEvent('battleStateUpdate', { gameState: currentAnimationState });
            }

            await waitForNextFrame();
            if (move.type === 'recruitment') {
                await delay(150);
            }
        }

        return currentAnimationState;
    }

    private inferActingSlot(meta: MoveMetadata, before: GameStateData): number {
        if (meta.type === 'army_move' && meta.sourceRegion !== undefined) {
            const owner = before.ownersByRegion?.[meta.sourceRegion];
            if (owner !== undefined) return owner;
        }
        if (meta.targetRegion !== undefined && (meta.type === 'recruit' || meta.type === 'upgrade')) {
            const owner = before.ownersByRegion?.[meta.targetRegion];
            if (owner !== undefined) return owner;
        }
        return before.currentPlayerSlot;
    }

    private metadataToWorldConflictAction(
        meta: MoveMetadata,
        slotIndex: number
    ): WorldConflictAction | null {
        switch (meta.type) {
            case 'army_move':
                if (
                    meta.sourceRegion === undefined ||
                    meta.targetRegion === undefined ||
                    meta.soldierCount === undefined
                ) {
                    return null;
                }
                return {
                    type: 'armyMove',
                    slotIndex,
                    source: meta.sourceRegion,
                    destination: meta.targetRegion,
                    count: meta.soldierCount
                };
            case 'recruit':
                if (meta.targetRegion === undefined) return null;
                return {
                    type: 'build',
                    slotIndex,
                    regionIndex: meta.targetRegion,
                    upgradeIndex: TEMPLE_UPGRADES_BY_NAME.SOLDIER.index
                };
            case 'upgrade':
                return null;
            default:
                return null;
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
        const playbackType = this.playbackTypeForMove(move, stateAfterMove);

        switch (playbackType) {
            case 'conquest':
                await this.battleCoordinator.playConquest(move, regions);
                if (stateAfterMove) {
                    dispatchGameEvent('battleStateUpdate', { gameState: stateAfterMove });
                }
                break;
            case 'failed_attack':
                await this.battleCoordinator.playFailedAttack(
                    {
                        ...move,
                        type: 'failed_attack',
                        targetRegion: move.targetRegion ?? move.regionIndex
                    },
                    regions
                );
                if (stateAfterMove) {
                    dispatchGameEvent('battleStateUpdate', { gameState: stateAfterMove });
                }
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

    /**
     * Pick conquest vs failed_attack animation from authoritative post-move state.
     * Classification heuristics can disagree across replay paths; ownership always wins.
     */
    private playbackTypeForMove(
        move: DetectedMove,
        stateAfterMove?: GameStateData
    ): DetectedMove['type'] {
        if (!stateAfterMove || !move.attackSequence?.length) {
            return move.type;
        }

        const source = move.sourceRegion;
        const target = move.type === 'failed_attack' ? (move.targetRegion ?? move.regionIndex) : move.regionIndex;
        if (source === undefined || target === undefined) {
            return move.type;
        }

        const sourceOwner = stateAfterMove.ownersByRegion?.[source];
        const targetOwner = stateAfterMove.ownersByRegion?.[target];
        if (sourceOwner !== undefined && sourceOwner === targetOwner) {
            return 'conquest';
        }
        if (sourceOwner !== undefined && sourceOwner !== targetOwner) {
            return 'failed_attack';
        }

        return move.type;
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
