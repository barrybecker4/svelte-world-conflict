import type { Player } from '$lib/game/entities/gameTypes';

/**
 * Composable for managing player animation state
 * Note: This is a helper function that returns animation state functions.
 * The actual reactive logic should be in the component using this composable.
 */
export function usePlayerAnimations() {
    let previousPositions: Record<number, number> = {};
    let animatingPlayers: Set<number> = new Set();
    let diagonalAnimations: Set<number> = new Set();

    function updateAnimations(
        players: Player[],
        playerPositions: Record<number, number>
    ) {
        players.forEach(player => {
            const currentPos = playerPositions[player.slotIndex] ?? 10;
            const prevPos = previousPositions[player.slotIndex];
            
            if (prevPos !== undefined && prevPos !== currentPos) {
                // Position changed - trigger animation
                animatingPlayers.add(player.slotIndex);
                
                // Check if this is a diagonal move (go to prison from position 30 to 0)
                if (prevPos === 30 && currentPos === 0) {
                    diagonalAnimations.add(player.slotIndex);
                }
                
                // Clear animation after duration (longer for better visibility)
                setTimeout(() => {
                    animatingPlayers.delete(player.slotIndex);
                    diagonalAnimations.delete(player.slotIndex);
                }, 1500);
            }
            
            previousPositions[player.slotIndex] = currentPos;
        });
    }

    function initializePositions(
        players: Player[],
        playerPositions: Record<number, number>
    ) {
        players.forEach(player => {
            previousPositions[player.slotIndex] = playerPositions[player.slotIndex] ?? 10;
        });
    }

    function isAnimating(slotIndex: number): boolean {
        return animatingPlayers.has(slotIndex);
    }

    function isDiagonalAnimation(slotIndex: number): boolean {
        return diagonalAnimations.has(slotIndex);
    }

    return {
        updateAnimations,
        initializePositions,
        isAnimating,
        isDiagonalAnimation
    };
}

