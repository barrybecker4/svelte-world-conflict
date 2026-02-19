/**
 * Composable for managing effective player positions with animation support
 */
import { movementAnimations, isPlayerAnimating } from '$lib/client/stores/movementAnimationStore';
import { get } from 'svelte/store';
import type { Player } from '$lib/game/entities/gameTypes';

export interface UseAnimationPositionsReturn {
    effectivePlayerPositions: Record<number, number>;
    isAnimating: (slotIndex: number) => boolean;
    isDiagonalAnimation: (slotIndex: number) => boolean;
}

export function useAnimationPositions(
    players: Player[],
    playerPositions: Record<number, number>
): UseAnimationPositionsReturn {
    // Subscribe to movement animations store for reactivity
    let animationsStore = $state(get(movementAnimations));

    $effect(() => {
        const unsubscribe = movementAnimations.subscribe(value => {
            animationsStore = value;
        });
        return unsubscribe;
    });

    // Create effective player positions that use animated positions when available
    const effectivePlayerPositions = $derived(
        (() => {
            const effective: Record<number, number> = {};
            const currentAnimations = animationsStore;

            players.forEach(player => {
                // Check for active animation for this player
                let animatedPos: number | null = null;
                let useAnimatedPosition = false;

                for (const anim of currentAnimations.values()) {
                    if (anim.replay.playerSlotIndex === player.slotIndex && anim.phase !== 'done') {
                        // If animation is in dice-rolling phase, use fromPosition to prevent jumping
                        // If animation is in moving phase, use currentPosition for step-by-step movement
                        if (anim.phase === 'dice-rolling') {
                            // During dice rolling, keep piece at starting position
                            animatedPos = anim.replay.fromPosition;
                            useAnimatedPosition = true;
                        } else if (anim.phase === 'moving') {
                            // During movement, use the current animated position
                            animatedPos = anim.currentPosition;
                            useAnimatedPosition = true;
                        }
                        break;
                    }
                }

                // If we have an active animation, use the animated position
                // Otherwise, use the game state position
                const gameStatePos = playerPositions[player.slotIndex] ?? 10;
                const finalPos = useAnimatedPosition && animatedPos !== null ? animatedPos : gameStatePos;

                effective[player.slotIndex] = finalPos;
            });

            return effective;
        })()
    );

    function isAnimatingPlayer(slotIndex: number): boolean {
        return isPlayerAnimating(slotIndex);
    }

    function isDiagonalAnimationPlayer(slotIndex: number): boolean {
        // Check if there's an active animation that's diagonal
        for (const anim of animationsStore.values()) {
            if (anim.replay.playerSlotIndex === slotIndex && anim.phase !== 'done' && anim.replay.isDiagonal) {
                return true;
            }
        }
        return false;
    }

    return {
        effectivePlayerPositions,
        isAnimating: isAnimatingPlayer,
        isDiagonalAnimation: isDiagonalAnimationPlayer
    };
}
