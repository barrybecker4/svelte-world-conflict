/**
 * Piece Animator
 * Handles animation of player pieces moving across the board
 */

import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';

export interface AnimationOptions {
    duration?: number; // Animation duration in milliseconds
    diagonal?: boolean; // Whether to use diagonal movement (for "go to prison")
}

export class PieceAnimator {
    /**
     * Animate a piece from one position to another
     * Returns a promise that resolves when animation completes
     */
    static async animatePiece(
        element: HTMLElement,
        fromPosition: number,
        toPosition: number,
        spaces: number,
        options: AnimationOptions = {}
    ): Promise<void> {
        const duration = options.duration || 1000;
        const diagonal = options.diagonal || false;

        // If diagonal movement (go to prison), animate directly
        if (diagonal) {
            return this.animateDiagonal(element, fromPosition, toPosition, duration);
        }

        // Normal movement - animate through intermediate positions
        return this.animateStepwise(element, fromPosition, toPosition, spaces, duration);
    }

    /**
     * Animate piece moving step by step through each space
     */
    private static async animateStepwise(
        element: HTMLElement,
        fromPosition: number,
        toPosition: number,
        spaces: number,
        duration: number
    ): Promise<void> {
        const stepDuration = duration / spaces;
        let currentPosition = fromPosition;

        for (let i = 0; i < spaces; i++) {
            currentPosition = (currentPosition + 1) % GALACTOPOLY_CONSTANTS.BOARD_SIZE;
            
            // Calculate position on board
            const position = this.getBoardCoordinates(currentPosition);
            
            // Animate to this position
            element.style.transition = `transform ${stepDuration}ms ease-out`;
            element.style.transform = `translate(${position.x}px, ${position.y}px)`;
            
            // Wait for this step to complete
            await new Promise(resolve => setTimeout(resolve, stepDuration));
        }
    }

    /**
     * Animate piece moving diagonally (for "go to prison")
     */
    private static async animateDiagonal(
        element: HTMLElement,
        fromPosition: number,
        toPosition: number,
        duration: number
    ): Promise<void> {
        const fromCoords = this.getBoardCoordinates(fromPosition);
        const toCoords = this.getBoardCoordinates(toPosition);

        element.style.transition = `transform ${duration}ms ease-in-out`;
        element.style.transform = `translate(${toCoords.x}px, ${toCoords.y}px)`;

        await new Promise(resolve => setTimeout(resolve, duration));
    }

    /**
     * Get board coordinates for a position
     * This is a simplified version - actual implementation would need
     * to account for the actual board layout and space positions
     */
    private static getBoardCoordinates(position: number): { x: number; y: number } {
        // This is a placeholder - the actual coordinates would need to be
        // calculated based on the actual board layout in the DOM
        // For now, return relative offsets that will be handled by CSS
        return { x: 0, y: 0 };
    }
}

