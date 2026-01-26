<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { FloatingTextMessage } from 'shared-ui';
    import { tick } from 'svelte';
    import type { ActionReturn } from 'svelte/action';
    import { logger } from 'multiplayer-framework/shared';

    // Constants
    const HORIZONTAL_OFFSET = 40; // Pixels to the right of credit display for floating text
    const ANIMATION_CLEANUP_DELAY = 4000; // Milliseconds before removing animation from state
    const FLOATING_TEXT_DURATION = 3000; // Duration of floating text animation in milliseconds
    const POSITIVE_COLOR = '#22c55e'; // Green color for positive credit changes
    const NEGATIVE_COLOR = '#ef4444'; // Red color for negative credit changes

    interface Props {
        gameState: GalactopolyGameStateData;
    }

    let { gameState }: Props = $props();

    // Credit change tracking for floating text animations
    interface FloatingTextAnimation {
        id: string;
        slotIndex: number;
        amount: number;
        x: number;
        y: number;
    }

    // Track previous credit values to detect changes
    let previousCredits = $state<Record<number, number>>({});

    // Track active floating text animations
    let floatingTexts = $state<FloatingTextAnimation[]>([]);

    // Map to store refs to credit display elements
    // Use a Map to store refs keyed by slot index
    let creditElementRefs = $state(new Map<number, HTMLDivElement>());

    // Action function to set ref for a player slot
    export function setCreditRef(element: HTMLDivElement, slotIndex: number): ActionReturn {
        creditElementRefs.set(slotIndex, element);
        return {
            destroy() {
                creditElementRefs.delete(slotIndex);
            }
        };
    }

    // Track if this is the initial load (don't show animations on initial load)
    let isInitialLoad = $state(true);

    /**
     * Initialize previous credits on first load without triggering animations
     */
    function initializePreviousCredits(
        currentPlayerCredits: Record<number, number>,
        players: Array<{ slotIndex: number }>
    ): void {
        const initialCredits: Record<number, number> = {};
        for (const player of players) {
            initialCredits[player.slotIndex] = currentPlayerCredits[player.slotIndex] || 0;
        }
        previousCredits = initialCredits;
        logger.debug('[CreditChangeFloatingText] Initial credits:', initialCredits);
    }

    /**
     * Get the screen position for floating text relative to the credit display element
     * Returns null if the element cannot be found
     */
    function getCreditElementPosition(slotIndex: number): { x: number; y: number } | null {
        // Try to get element from refs first
        const creditElement = creditElementRefs.get(slotIndex);
        if (creditElement) {
            const rect = creditElement.getBoundingClientRect();
            return {
                x: rect.right + HORIZONTAL_OFFSET,
                y: rect.top + rect.height / 2
            };
        }

        // Fallback: try to find element by querying DOM
        // This handles cases where refs aren't set yet
        const playerRow = document.querySelector(`[data-player-slot="${slotIndex}"]`);
        if (playerRow) {
            const creditsDiv = playerRow.querySelector('.player-row-credits') as HTMLElement;
            if (creditsDiv) {
                const rect = creditsDiv.getBoundingClientRect();
                return {
                    x: rect.right + HORIZONTAL_OFFSET,
                    y: rect.top + rect.height / 2
                };
            }
        }

        return null;
    }

    /**
     * Create and schedule a floating text animation for a credit change
     */
    function createFloatingTextAnimation(slotIndex: number, difference: number): void {
        tick().then(() => {
            const position = getCreditElementPosition(slotIndex);

            if (!position || position.x <= 0 || position.y <= 0) {
                logger.warn(
                    `[CreditChangeFloatingText] Could not find element or position for slot ${slotIndex}, ` +
                    `x=${position?.x ?? 0}, y=${position?.y ?? 0}`
                );
                return;
            }

            // Create unique animation ID
            const animationId = `credit-${slotIndex}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

            // Create new floating text animation
            const newAnimation: FloatingTextAnimation = {
                id: animationId,
                slotIndex,
                amount: difference,
                x: position.x,
                y: position.y
            };

            floatingTexts = [...floatingTexts, newAnimation];

            // Remove animation after it completes
            setTimeout(() => {
                floatingTexts = floatingTexts.filter(ft => ft.id !== animationId);
            }, ANIMATION_CLEANUP_DELAY);
        });
    }

    /**
     * Process credit changes for a single player
     */
    function processPlayerCreditChange(
        slotIndex: number,
        currentCredits: number,
        previousCredit: number
    ): void {
        const difference = currentCredits - previousCredit;

        if (difference === 0) {
            return;
        }

        createFloatingTextAnimation(slotIndex, difference);
        previousCredits[slotIndex] = currentCredits;
    }

    // Watch for credit changes and trigger animations
    $effect(() => {
        // Access reactive dependencies at the top level to ensure tracking
        const currentPlayerCredits = gameState?.playerCredits;
        const players = gameState?.players;

        // Handle initial load
        if (isInitialLoad) {
            if (currentPlayerCredits && players) {
                initializePreviousCredits(currentPlayerCredits, players);
            }
            isInitialLoad = false;
            return;
        }

        // Process credit changes for all players
        if (currentPlayerCredits && players) {
            for (const player of players) {
                const slotIndex = player.slotIndex;
                const currentCredits = currentPlayerCredits[slotIndex] || 0;
                const previousCredit = previousCredits[slotIndex] ?? currentCredits;

                if (currentCredits !== previousCredit) {
                    processPlayerCreditChange(slotIndex, currentCredits, previousCredit);
                }
            }
        }
    });
</script>

<!-- Floating text animations for credit adjustments -->
{#each floatingTexts as floatingText (floatingText.id)}
    <FloatingTextMessage
        x={floatingText.x}
        y={floatingText.y}
        text={floatingText.amount > 0 ? `+${floatingText.amount}` : `${floatingText.amount}`}
        color={floatingText.amount > 0 ? POSITIVE_COLOR : NEGATIVE_COLOR}
        duration={FLOATING_TEXT_DURATION}
    />
{/each}

