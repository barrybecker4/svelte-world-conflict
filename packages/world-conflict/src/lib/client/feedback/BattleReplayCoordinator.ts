import { audioSystem } from '#lib/client/audio/AudioSystem.js';
import { SOUNDS } from '#lib/client/audio/sounds.js';
import { BattleAnimationSystem } from '#lib/client/rendering/BattleAnimationSystem.js';
import type { DetectedMove } from './MoveDetector';
import { FeedbackPlayer } from './FeedbackPlayer';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { delay, waitForNextFrame, dispatchGameEvent } from './utils';

/**
 * Coordinates battle replay animations and sound effects
 * Extracted from MoveReplayer to separate complex battle animation logic
 */
export class BattleReplayCoordinator {
    private battleAnimationSystem: BattleAnimationSystem | null = null;
    private feedbackPlayer: FeedbackPlayer;

    constructor(feedbackPlayer: FeedbackPlayer) {
        this.feedbackPlayer = feedbackPlayer;
    }

    /**
     * Set the battle animation system for playing battle sequences
     */
    setBattleAnimationSystem(system: BattleAnimationSystem): void {
        this.battleAnimationSystem = system;
    }

    /**
     * Play conquest feedback with multiple sounds and visual highlight
     * If attack sequence is available, play blow-by-blow battle animation.
     * Empty neutral (no defenders) always uses simple feedback to avoid a visual glitch
     * where soldiers would appear to move to target, then back to source, then to target again.
     * When the server sends an attackSequence we always prefer full battle when the system is ready.
     */
    async playConquest(move: DetectedMove, regions: any[]): Promise<void> {
        const hasBattleData = move.attackSequence && move.attackSequence.length > 0;
        const wasEmptyNeutral = !hasBattleData && this.isEmptyNeutralConquest(move);
        if (wasEmptyNeutral) {
            await this.playSimpleConquestFeedback(move);
            return;
        }
        if (hasBattleData && !this.battleAnimationSystem) {
            for (let i = 0; i < 12; i++) {
                await delay(50);
                if (this.battleAnimationSystem) break;
            }
        }
        const useFullBattle = hasBattleData && this.battleAnimationSystem;

        if (useFullBattle) {
            await this.playFullBattleAnimation(move, regions);
        } else {
            await this.playSimpleConquestFeedback(move);
        }
    }

    /**
     * True if this conquest was of an empty neutral region (no defenders).
     * We use simple feedback for these to avoid halfway->source->target animation glitch.
     * Checks move.oldCount, then previousGameState defender count so metadata-built moves work.
     */
    private isEmptyNeutralConquest(move: DetectedMove): boolean {
        if (move.oldCount === 0) return true;
        const prev = move.previousGameState;
        const target = move.regionIndex;
        if (!prev?.soldiersByRegion) return false;
        const defenderCount = (prev.soldiersByRegion[target] || []).length;
        return defenderCount === 0;
    }

    /**
     * Run shared battle sequence: prepare halfway, play sequence, run completion step, then highlight.
     */
    private async runBattleSequence(
        move: DetectedMove,
        regions: any[],
        sourceRegion: number,
        targetRegion: number,
        attackingSoldierCount: number,
        completionStep: (animationState: any) => Promise<void>,
        highlightRegion: number,
        highlightType: 'conquest' | 'defended'
    ): Promise<void> {
        const previousGameState = move.previousGameState;
        const animationState = await this.prepareAttackAnimation(
            previousGameState,
            sourceRegion,
            targetRegion,
            attackingSoldierCount
        );
        await this.playBattleSequenceWithEffects(move.attackSequence!, regions, sourceRegion, targetRegion);
        await completionStep(animationState);
        this.feedbackPlayer.highlightRegion(highlightRegion, highlightType);
        await delay(GAME_CONSTANTS.FEEDBACK_HIGHLIGHT_MS);
    }

    /**
     * Play full blow-by-blow battle animation with casualties
     */
    private async playFullBattleAnimation(move: DetectedMove, regions: any[]): Promise<void> {
        const sourceRegion = move.sourceRegion !== undefined ? move.sourceRegion : 0;
        const targetRegion = move.regionIndex;
        const previousGameState = move.previousGameState;
        const finalGameState = move.finalGameState;

        const finalTargetCount = finalGameState.soldiersByRegion?.[targetRegion]?.length || 0;
        let attackingSoldierCount = 0;
        if (move.attackSequence && move.attackSequence.length > 0) {
            let totalAttackerCasualties = 0;
            for (const event of move.attackSequence) {
                totalAttackerCasualties += event.attackerCasualties || 0;
            }
            attackingSoldierCount = finalTargetCount + totalAttackerCasualties;
        } else {
            const previousSourceCount = previousGameState.soldiersByRegion?.[sourceRegion]?.length || 0;
            const finalSourceCount = finalGameState.soldiersByRegion?.[sourceRegion]?.length || 0;
            attackingSoldierCount = Math.max(0, previousSourceCount - finalSourceCount);
        }

        await this.runBattleSequence(
            move,
            regions,
            sourceRegion,
            targetRegion,
            attackingSoldierCount,
            anim => this.completeConquest(anim, finalGameState, sourceRegion, targetRegion),
            move.regionIndex,
            'conquest'
        );
    }

    /**
     * Prepare animation state with soldiers positioned halfway to target
     */
    private async prepareAttackAnimation(
        previousGameState: any,
        sourceRegion: number,
        targetRegion: number,
        attackingSoldierCount: number
    ): Promise<any> {
        if (!previousGameState || !previousGameState.soldiersByRegion) {
            return null;
        }

        const animationState = JSON.parse(JSON.stringify(previousGameState));
        const soldierArray = animationState.soldiersByRegion[sourceRegion] || [];

        // Mark attacking soldiers (server uses pop() from end of array)
        const startIndex = Math.max(0, soldierArray.length - attackingSoldierCount);
        for (let i = startIndex; i < soldierArray.length; i++) {
            soldierArray[i].attackedRegion = targetRegion;
        }

        this.dispatchBattleStateUpdate(animationState);

        // Wait for halfway animation to complete
        await waitForNextFrame();
        await delay(GAME_CONSTANTS.SOLDIER_MOVE_ANIMATION_MS);

        return animationState;
    }

    /**
     * Play battle sequence with casualty smoke effects
     */
    private async playBattleSequenceWithEffects(
        attackSequence: any[],
        regions: any[],
        sourceRegion: number,
        targetRegion: number
    ): Promise<void> {
        const onCasualties = (attackerCasualties: number, defenderCasualties: number) => {
            if (typeof window !== 'undefined' && (attackerCasualties > 0 || defenderCasualties > 0)) {
                window.dispatchEvent(
                    new CustomEvent('battleCasualties', {
                        detail: {
                            sourceRegion,
                            targetRegion,
                            attackerCasualties,
                            defenderCasualties
                        }
                    })
                );
            }
        };

        await this.battleAnimationSystem!.playAttackSequence(attackSequence, regions, onCasualties);
        await delay(GAME_CONSTANTS.BATTLE_END_WAIT_MS);
    }

    /**
     * Complete the conquest by animating survivors from halfway to target
     * Survivors continue from their halfway position (attackedRegion) to the target (movingToRegion)
     */
    private async completeConquest(
        animationState: any,
        finalGameState: any,
        sourceRegion: number,
        targetRegion: number
    ): Promise<void> {
        if (finalGameState && animationState) {
            const wasSuccessful = this.isConquestSuccessful(finalGameState, sourceRegion, targetRegion);

            if (!wasSuccessful) {
                audioSystem.playSound(SOUNDS.REGION_CONQUERED);
                return;
            }

            // Animate survivors from halfway (attackedRegion) to target (movingToRegion)
            // No clearBattlefield needed - soldiers continue from their current halfway position
            await this.animateSurvivorsToTarget(animationState, finalGameState, sourceRegion, targetRegion);
        }

        audioSystem.playSound(SOUNDS.REGION_CONQUERED);
    }

    /**
     * Animate surviving attackers from their halfway position to the target
     * Changes attackedRegion to movingToRegion to continue the animation
     */
    private async animateSurvivorsToTarget(
        animationState: any,
        finalGameState: any,
        sourceRegion: number,
        targetRegion: number
    ): Promise<void> {
        const survivors = finalGameState.soldiersByRegion?.[targetRegion] || [];
        const survivorIds = new Set(survivors.map((s: any) => s.i));

        // Build state where survivors continue from halfway (change attackedRegion to movingToRegion)
        const continueState = JSON.parse(JSON.stringify(animationState));
        const sourceSoldiers = continueState.soldiersByRegion[sourceRegion] || [];

        // Update soldiers: survivors get movingToRegion, dead attackers are removed
        continueState.soldiersByRegion[sourceRegion] = sourceSoldiers
            .filter((s: any) => {
                // Keep soldiers not attacking OR survivors
                return !s.attackedRegion || survivorIds.has(s.i);
            })
            .map((s: any) => {
                if (s.attackedRegion === targetRegion && survivorIds.has(s.i)) {
                    // Survivor: change from attackedRegion (halfway) to movingToRegion (continue to target)
                    return {
                        ...s,
                        attackedRegion: undefined,
                        movingToRegion: targetRegion
                    };
                }
                // Non-attacking soldier stays as is
                return {
                    ...s,
                    attackedRegion: undefined,
                    movingToRegion: undefined
                };
            });

        // Clear target - survivors are animating there from source
        continueState.soldiersByRegion[targetRegion] = [];

        // Update ownership to show conquest
        continueState.ownersByRegion = {
            ...continueState.ownersByRegion,
            [targetRegion]: finalGameState.ownersByRegion[targetRegion]
        };

        this.dispatchBattleStateUpdate(continueState);

        await waitForNextFrame();
        await delay(GAME_CONSTANTS.SOLDIER_MOVE_ANIMATION_MS);
    }

    /**
     * Helper to dispatch battle state updates
     */
    private dispatchBattleStateUpdate(gameState: any): void {
        dispatchGameEvent('battleStateUpdate', { gameState });
    }

    /**
     * Check if the conquest was successful (attackers now own the target).
     */
    private isConquestSuccessful(finalGameState: any, sourceRegion: number, targetRegion: number): boolean {
        const targetSoldiers = finalGameState.soldiersByRegion?.[targetRegion] || [];
        const sourceOwner = finalGameState.ownersByRegion?.[sourceRegion];
        const targetOwner = finalGameState.ownersByRegion?.[targetRegion];
        return targetSoldiers.length > 0 && sourceOwner !== undefined && sourceOwner === targetOwner;
    }

    /**
     * Simple conquest feedback without blow-by-blow animation (empty neutral).
     */
    private async playSimpleConquestFeedback(move: DetectedMove): Promise<void> {
        if (move.sourceRegion !== undefined) {
            const soldierCount = move.soldierCount || (move.newCount || 1) - (move.oldCount || 0);
            const movementMove = {
                type: 'movement' as const,
                regionIndex: move.regionIndex,
                oldCount: move.oldCount || 0,
                newCount: move.newCount || soldierCount,
                soldierCount,
                sourceRegion: move.sourceRegion
            };
            await this.feedbackPlayer.playMovement(movementMove, move.previousGameState);
        }

        audioSystem.playSound(SOUNDS.ATTACK);
        await delay(200);
        audioSystem.playSound(SOUNDS.COMBAT);
        await delay(GAME_CONSTANTS.QUICK_ANIMATION_MS);
        audioSystem.playSound(SOUNDS.REGION_CONQUERED);

        this.feedbackPlayer.highlightRegion(move.regionIndex, 'conquest');
        await delay(GAME_CONSTANTS.FEEDBACK_HIGHLIGHT_MS);
    }

    /**
     * Play failed attack (retreat) animation
     * Shows attackers moving halfway, battle with casualties, then survivors retreating back to source
     */
    async playFailedAttack(move: DetectedMove, regions: any[]): Promise<void> {
        const hasBattleData = move.attackSequence && move.attackSequence.length > 0;
        if (hasBattleData && !this.battleAnimationSystem) {
            for (let i = 0; i < 12; i++) {
                await delay(50);
                if (this.battleAnimationSystem) break;
            }
        }
        if (hasBattleData && this.battleAnimationSystem) {
            await this.playFullRetreatAnimation(move, regions);
        } else {
            await this.playSimpleRetreatFeedback(move);
        }
    }

    /**
     * Play full blow-by-blow retreat animation with casualties
     */
    private async playFullRetreatAnimation(move: DetectedMove, regions: any[]): Promise<void> {
        const sourceRegion = move.sourceRegion !== undefined ? move.sourceRegion : move.regionIndex;
        const targetRegion = move.targetRegion !== undefined ? move.targetRegion : 0;
        const previousGameState = move.previousGameState;
        const finalGameState = move.finalGameState;

        let attackingSoldierCount = 0;
        if (move.attackSequence && move.attackSequence.length > 0) {
            let totalAttackerCasualties = 0;
            for (const event of move.attackSequence) {
                totalAttackerCasualties += event.attackerCasualties || 0;
            }
            const finalSourceCount = finalGameState?.soldiersByRegion?.[sourceRegion]?.length || 0;
            const previousSourceCount = previousGameState?.soldiersByRegion?.[sourceRegion]?.length || 0;
            attackingSoldierCount = Math.max(0, previousSourceCount - finalSourceCount + totalAttackerCasualties);
            if (attackingSoldierCount === 0) {
                attackingSoldierCount = totalAttackerCasualties + 1;
            }
        } else {
            attackingSoldierCount = move.soldierCount || 1;
        }

        await this.runBattleSequence(
            move,
            regions,
            sourceRegion,
            targetRegion,
            attackingSoldierCount,
            anim => this.animateSurvivorsRetreat(anim, finalGameState, sourceRegion, targetRegion),
            targetRegion,
            'defended'
        );
    }

    /**
     * Animate surviving attackers retreating from their halfway position back to source
     * Clears attackedRegion to trigger CSS transition back to source position
     */
    private async animateSurvivorsRetreat(
        animationState: any,
        finalGameState: any,
        sourceRegion: number,
        targetRegion: number
    ): Promise<void> {
        if (!animationState || !finalGameState) return;

        // Get survivors (soldiers still at source in final state)
        const survivors = finalGameState.soldiersByRegion?.[sourceRegion] || [];
        const survivorIds = new Set(survivors.map((s: any) => s.i));

        // Build state where survivors return from halfway (clear attackedRegion)
        const retreatState = JSON.parse(JSON.stringify(animationState));
        const sourceSoldiers = retreatState.soldiersByRegion[sourceRegion] || [];

        // Update soldiers: survivors clear attackedRegion (animate back), dead attackers are removed
        retreatState.soldiersByRegion[sourceRegion] = sourceSoldiers
            .filter((s: any) => {
                // Keep soldiers not attacking OR survivors who will retreat
                return !s.attackedRegion || survivorIds.has(s.i);
            })
            .map((s: any) => {
                // Clear attackedRegion for all - survivors animate back, non-attackers stay put
                return {
                    ...s,
                    attackedRegion: undefined,
                    movingToRegion: undefined
                };
            });

        // Ownership unchanged - defenders keep the region
        // Don't modify ownersByRegion

        this.dispatchBattleStateUpdate(retreatState);

        // Play retreat sound
        audioSystem.playSound(SOUNDS.SOLDIERS_MOVE);

        await waitForNextFrame();
        await delay(GAME_CONSTANTS.SOLDIER_MOVE_ANIMATION_MS);
    }

    /**
     * Simple retreat feedback without blow-by-blow animation
     */
    private async playSimpleRetreatFeedback(move: DetectedMove): Promise<void> {
        const targetRegion = move.targetRegion !== undefined ? move.targetRegion : 0;

        audioSystem.playSound(SOUNDS.ATTACK);
        await delay(200);
        audioSystem.playSound(SOUNDS.COMBAT);
        await delay(GAME_CONSTANTS.QUICK_ANIMATION_MS);
        audioSystem.playSound(SOUNDS.SOLDIERS_MOVE); // Retreat sound

        this.feedbackPlayer.highlightRegion(targetRegion, 'defended');
        await delay(GAME_CONSTANTS.FEEDBACK_HIGHLIGHT_MS);
    }
}
