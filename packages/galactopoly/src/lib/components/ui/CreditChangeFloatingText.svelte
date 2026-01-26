<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { FloatingTextMessage } from 'shared-ui';
    import { tick, onDestroy } from 'svelte';
    import type { ActionReturn } from 'svelte/action';
    import { logger } from 'multiplayer-framework/shared';
    import { isPlayerAnimating } from '$lib/client/stores/movementAnimationStore';

    // Constants
    const HORIZONTAL_OFFSET = 40; // Pixels to the right of credit display for floating text
    const ANIMATION_CLEANUP_DELAY = 4000; // Milliseconds before removing animation from state
    const FLOATING_TEXT_DURATION = 3000; // Duration of floating text animation in milliseconds
    const POSITIVE_COLOR = '#22c55e'; // Green color for positive credit changes
    const NEGATIVE_COLOR = '#ef4444'; // Red color for negative credit changes
    const ANIMATION_CHECK_INTERVAL = 100; // Milliseconds between animation checks
    const MAX_ANIMATION_WAIT = 15000; // Maximum time to wait for animations (15 seconds)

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

    // Pending credit change to show after animation completes
    interface PendingCreditChange {
        slotIndex: number;
        difference: number;
        timestamp: number;
    }

    // Track previous credit values to detect changes
    let previousCredits = $state<Record<number, number>>({});

    // Track active floating text animations
    let floatingTexts = $state<FloatingTextAnimation[]>([]);

    // Queue of credit changes waiting for animations to complete
    let pendingCreditChanges = $state<PendingCreditChange[]>([]);

    // Map to store refs to credit display elements
    // Use a Map to store refs keyed by slot index
    let creditElementRefs = $state(new Map<number, HTMLDivElement>());

    // Interval for checking animation completion
    let animationCheckInterval: ReturnType<typeof setInterval> | null = null;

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
     * Check if any player is currently animating
     */
    function isAnyPlayerAnimating(): boolean {
        const players = gameState?.players;
        if (!players) return false;
        
        for (const player of players) {
            if (isPlayerAnimating(player.slotIndex)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Process pending credit changes when animations complete
     */
    function processPendingCreditChanges(): void {
        if (pendingCreditChanges.length === 0) return;
        
        const now = Date.now();
        const stillPending: PendingCreditChange[] = [];
        
        for (const change of pendingCreditChanges) {
            const waitTime = now - change.timestamp;
            
            // If we've waited too long, show anyway
            if (waitTime >= MAX_ANIMATION_WAIT) {
                createFloatingTextAnimation(change.slotIndex, change.difference);
                continue;
            }
            
            // Check if the specific player's animation is done
            if (!isPlayerAnimating(change.slotIndex) && !isAnyPlayerAnimating()) {
                createFloatingTextAnimation(change.slotIndex, change.difference);
            } else {
                stillPending.push(change);
            }
        }
        
        pendingCreditChanges = stillPending;
        
        // Stop checking if no more pending changes
        if (pendingCreditChanges.length === 0 && animationCheckInterval) {
            clearInterval(animationCheckInterval);
            animationCheckInterval = null;
        }
    }

    /**
     * Start the animation check interval if not already running
     */
    function startAnimationCheckInterval(): void {
        if (animationCheckInterval) return;
        
        animationCheckInterval = setInterval(() => {
            processPendingCreditChanges();
        }, ANIMATION_CHECK_INTERVAL);
    }

    // Cleanup interval on destroy
    onDestroy(() => {
        if (animationCheckInterval) {
            clearInterval(animationCheckInterval);
            animationCheckInterval = null;
        }
    });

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
     * Queue a credit change to be shown after animations complete
     */
    function queueCreditChange(slotIndex: number, difference: number): void {
        // Check if there's already a pending change for this slot and merge them
        const existingIndex = pendingCreditChanges.findIndex(c => c.slotIndex === slotIndex);
        if (existingIndex >= 0) {
            // Merge the differences
            pendingCreditChanges[existingIndex].difference += difference;
            pendingCreditChanges = [...pendingCreditChanges];
        } else {
            pendingCreditChanges = [...pendingCreditChanges, {
                slotIndex,
                difference,
                timestamp: Date.now()
            }];
        }
        
        // Start checking for animation completion
        startAnimationCheckInterval();
    }

    /**
     * Process credit changes for a single player
     * If animations are active, queue the change for later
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

        // Update tracked credits immediately to avoid duplicate detections
        previousCredits[slotIndex] = currentCredits;

        // Check if any player is currently animating
        if (isAnyPlayerAnimating()) {
            // Queue the credit change for after animation completes
            logger.debug(`[CreditChangeFloatingText] Queueing credit change for slot ${slotIndex}: ${difference} (animation in progress)`);
            queueCreditChange(slotIndex, difference);
        } else {
            // No animation, show immediately
            createFloatingTextAnimation(slotIndex, difference);
        }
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

