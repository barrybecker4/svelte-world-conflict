<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { DiceDisplay, FeedbackButton, FeedbackDialog } from 'shared-ui';
    import { formatCredits } from '$lib/utils/formatUtils';
    import { movementAnimations } from '$lib/client/stores/movementAnimationStore';
    import { get } from 'svelte/store';
    import PlayerEventLog from '../ui/PlayerEventLog.svelte';
    import PlayerList from '../ui/PlayerList.svelte';
    import JailActions from '../ui/JailActions.svelte';
    import NegativeCreditsWarning from '../ui/NegativeCreditsWarning.svelte';
    import BankruptcyIcon from './icons/BankruptcyIcon.svg?raw';
    import BankruptcyConfirmModal from '../modals/BankruptcyConfirmModal.svelte';
    import { goto } from '$app/navigation';
    import CreditChangeFloatingText from '../ui/CreditChangeFloatingText.svelte';
    import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { extractSvgContent } from '$lib/utils/svgUtils';
    import { useNegativeCreditsTimer } from '$lib/composables/useNegativeCreditsTimer';
    import { VERSION } from '$lib/version';

    interface Props {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        /** Which player should be considered "taking their turn" for UI purposes (can be overridden during animations). */
        currentTurnSlotIndex: number;
        onRollDice: (() => void) | null;
        onEndTurn: (() => void) | null;
        onJailAction: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
        onBankrupt: (() => void) | null;
        onTrade: (() => void) | null;
        diceValues: number[];
        diceColor: string;
        showDice: boolean;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
        isProcessingEndTurn?: boolean;
    }

    let { gameState, playerSlotIndex, currentTurnSlotIndex, onRollDice, onEndTurn, onJailAction, onBankrupt, onTrade, diceValues, diceColor, showDice, hasPendingAction = false, isProcessingDice = false, isProcessingEndTurn = false }: Props = $props();

    // Subscribe to movement animations store for reactivity
    let animationsStore = $state(get(movementAnimations));

    $effect(() => {
        const unsubscribe = movementAnimations.subscribe(value => {
            animationsStore = value;
        });
        return unsubscribe;
    });

    // Check if player can end turn based on game rules
    const canEndTurn = $derived.by(() => {
        // Must be the player's turn
        if (currentTurnSlotIndex !== playerSlotIndex) {
            return false;
        }

        // Must have rolled
        if (!gameState.hasRolled) {
            return false;
        }

        // If player is in jail and has rolled, they can end turn
        // (This handles the case where they went to jail from triple doubles)
        // But cannot end turn with negative credits even in jail
        if (isPlayerInJail) {
            const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
            if (playerCredits < 0) {
                return false;
            }
            return true;
        }

        // If rolled doubles, can roll again (unless 3 doubles = jail)
        // However, if doublesCount is 0, it means the player got out of jail with doubles
        // and should be able to end their turn (no extra roll after jail escape)
        // Compute isDoubles from dice values if not available
        const lastRoll = gameState.lastDiceRoll;
        const isDoubles = lastRoll ? (lastRoll.die1 === lastRoll.die2) : false;
        if (isDoubles && gameState.doublesCount > 0 && gameState.doublesCount < 3) {
            return false; // Can roll again (only if doublesCount > 0, meaning not from jail escape)
        }

        // Cannot end turn with negative credits
        const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
        if (playerCredits < 0) {
            return false;
        }

        return true;
    });

    // Check if player is currently animating (dice roll or movement)
    const isPlayerCurrentlyAnimating = $derived.by(() => {
        const animations = animationsStore;
        for (const anim of animations.values()) {
            if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase !== 'done') {
                return true;
            }
        }
        return false;
    });

    // Negative credits timer using composable
    const timerInfo = $derived.by(() => useNegativeCreditsTimer(
        gameState,
        currentTurnSlotIndex,
        playerSlotIndex
    ));
    const hasNegativeCredits = $derived(timerInfo.hasNegativeCredits);
    const NEGATIVE_CREDITS_TIMEOUT_MS = GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS;

    // Current time state - updated by interval to trigger reactivity
    let currentTime = $state(Date.now());

    // Calculate remaining time
    const timeRemaining = $derived.by(() => {
        const timer = timerInfo.negativeCreditsTimer;
        if (!timer) return null;
        const elapsed = currentTime - timer;
        const remaining = Math.max(0, timerInfo.NEGATIVE_CREDITS_TIMEOUT_MS - elapsed);
        return remaining;
    });

    // Format time remaining as MM:SS
    const timeRemainingFormatted = $derived.by(() => {
        if (timeRemaining === null) return null;
        const seconds = Math.floor(timeRemaining / 1000);
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${minutes}:${secs.toString().padStart(2, '0')}`;
    });

    // Update timer display every second
    let timerUpdateInterval: ReturnType<typeof setInterval> | null = $state(null);
    
    // Track if we've already triggered bankruptcy for this timer expiration
    let hasTriggeredBankruptcy = $state(false);
    // Track the timer value to detect when it changes (new timer started)
    let lastTimerValue = $state<number | null>(null);

    $effect(() => {
        if (hasNegativeCredits && timerInfo.negativeCreditsTimer) {
            // Reset bankruptcy trigger flag if timer changed (new timer started)
            if (lastTimerValue !== timerInfo.negativeCreditsTimer) {
                hasTriggeredBankruptcy = false;
                lastTimerValue = timerInfo.negativeCreditsTimer;
            }
            
            // Start interval to update timer display
            timerUpdateInterval = setInterval(() => {
                // Update currentTime to trigger reactivity
                currentTime = Date.now();
            }, 1000);
        } else {
            // Clear interval when not needed
            if (timerUpdateInterval) {
                clearInterval(timerUpdateInterval);
                timerUpdateInterval = null;
            }
            // Reset flags when timer is cleared
            hasTriggeredBankruptcy = false;
            lastTimerValue = null;
        }

        return () => {
            if (timerUpdateInterval) {
                clearInterval(timerUpdateInterval);
            }
        };
    });

    // Auto-bankrupt when timer expires
    $effect(() => {
        // Only check if it's the current player's turn and they have negative credits
        if (currentTurnSlotIndex === playerSlotIndex && hasNegativeCredits && timerInfo.negativeCreditsTimer) {
            const remaining = timeRemaining;
            
            // If timer has expired (remaining is 0 or less) and we haven't already triggered bankruptcy
            if (remaining !== null && remaining <= 0 && !hasTriggeredBankruptcy) {
                hasTriggeredBankruptcy = true;
                // Automatically trigger bankruptcy
                onBankrupt?.();
            }
        }
    });

    // End Turn button should be disabled if:
    // - There are pending actions
    // - Dice is being processed (rolled but landing action not yet handled)
    // - End Turn is being processed (to prevent double clicks)
    // - Player is currently animating
    // - Turn cannot be ended based on game rules
    // - Player has negative credits
    const isEndTurnDisabled = $derived(
        hasPendingAction ||
        isProcessingDice ||
        isProcessingEndTurn ||
        isPlayerCurrentlyAnimating ||
        !canEndTurn ||
        hasNegativeCredits
    );

    // Check if current player is in jail
    const isPlayerInJail = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        return playerSlotIndex in (gameState.playersInJail || {});
    });

    // Get jail status for current player
    const jailStatus = $derived.by(() => {
        if (!isPlayerInJail) return null;
        return gameState.playersInJail?.[playerSlotIndex] || null;
    });

    // Check if player has "Get Out of Jail Free" card
    const hasGetOutOfJailCard = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        return (gameState.getOutOfJailCards?.[playerSlotIndex] || 0) > 0;
    });

    // Check if player can afford jail fine
    const canAffordJailFine = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
        return playerCredits >= 50; // JAIL_FINE constant
    });

    // Check if current player is eliminated
    const isCurrentPlayerEliminated = $derived(
        (gameState.eliminatedPlayers || []).includes(playerSlotIndex)
    );

    // Check if game is completed
    const isGameCompleted = $derived(
        gameState.status === 'COMPLETED'
    );

    // Which action is the primary (next required) - used for pulse glow
    type PrimaryAction = 'roll' | 'roll-again' | 'jail-roll' | 'jail-pay' | 'jail-card' | 'end-turn' | null;
    const primaryAction = $derived.by((): PrimaryAction => {
        if (isGameCompleted || currentTurnSlotIndex !== playerSlotIndex || isCurrentPlayerEliminated) {
            return null;
        }
        if (isPlayerInJail && !gameState.hasRolled && onJailAction) {
            if (hasGetOutOfJailCard && !canAffordJailFine) return 'jail-card';
            if (jailStatus?.canPay && canAffordJailFine && !hasGetOutOfJailCard) return 'jail-pay';
            return 'jail-roll';
        }
        if (!isPlayerInJail && !gameState.hasRolled && onRollDice) {
            const isDoublesAgain = gameState.lastDiceRoll?.isDoubles && gameState.doublesCount > 0 && gameState.doublesCount < 3;
            return isDoublesAgain ? 'roll-again' : 'roll';
        }
        if (gameState.hasRolled && onEndTurn && canEndTurn && !isEndTurnDisabled) {
            return 'end-turn';
        }
        return null;
    });

    const myPlayerName = $derived(gameState.players.find(p => p.slotIndex === playerSlotIndex)?.name);

    const bankruptcyIconContent = $derived(extractSvgContent(BankruptcyIcon));

    // Bankruptcy confirmation modal state
    let showBankruptcyModal = $state(false);

    // Feedback dialog state
    let showFeedbackDialog = $state(false);

    // Reference to CreditChangeFloatingText component to access its setCreditRef action
    let creditChangeFloatingText: CreditChangeFloatingText | null = $state(null);

    // Wrapper function for the setCreditRef action to handle null component reference
    function setCreditRef(element: HTMLDivElement, slotIndex: number) {
        if (creditChangeFloatingText) {
            return creditChangeFloatingText.setCreditRef(element, slotIndex);
        }
        return {
            destroy() {
                // No-op if component not ready
            }
        };
    }

    function handleBankruptcyClick() {
        showBankruptcyModal = true;
    }

    function handleBankruptcyConfirm() {
        showBankruptcyModal = false;
        onBankrupt?.();
    }

    function handleBankruptcyCancel() {
        showBankruptcyModal = false;
    }

    function handleLeave() {
        goto('/');
    }
</script>

<div class="game-info-panel">
    <div class="game-info-content">
        <div class="game-info-stats">
            <PlayerList
                {gameState}
                {currentTurnSlotIndex}
                {setCreditRef}
            />
        </div>

        <div class="game-info-right">
            {#if showDice}
                <div class="dice-display-container">
                    <svg viewBox="0 0 60 50" class="dice-svg" aria-label="Dice roll">
                        <DiceDisplay
                            dice={diceValues.length >= 2 ? diceValues : [1, 1]}
                            color={diceColor}
                            offsetX={6}
                            innerOffset={0}
                        />
                    </svg>
                </div>
            {/if}

            <!-- Negative credits warning -->
            {#if hasNegativeCredits && currentTurnSlotIndex === playerSlotIndex}
                <NegativeCreditsWarning
                    {hasNegativeCredits}
                    {timeRemainingFormatted}
                />
            {/if}

            <div class="game-info-actions">
                {#if isGameCompleted}
                    <!-- Show Leave button when game is completed -->
                    <button
                        class="game-button game-button-primary"
                        onclick={handleLeave}
                    >
                        Leave
                    </button>
                {:else if isPlayerInJail && currentTurnSlotIndex === playerSlotIndex && !gameState.hasRolled && onJailAction}
                    <JailActions
                        {isPlayerInJail}
                        {jailStatus}
                        {canAffordJailFine}
                        {hasGetOutOfJailCard}
                        {isProcessingDice}
                        {hasPendingAction}
                        {onJailAction}
                        primaryJailAction={primaryAction === 'jail-roll' ? 'roll-doubles' : primaryAction === 'jail-pay' ? 'pay' : primaryAction === 'jail-card' ? 'use-card' : undefined}
                    />
                {:else if currentTurnSlotIndex === playerSlotIndex && !gameState.hasRolled && onRollDice && !isPlayerInJail}
                    <!-- Normal roll dice button -->
                    {#if gameState.lastDiceRoll?.isDoubles && gameState.doublesCount > 0 && gameState.doublesCount < 3 && !isPlayerInJail}
                        <button class="game-button game-button-primary" class:action-primary={primaryAction === 'roll-again'} onclick={onRollDice}>You had double {gameState.lastDiceRoll.die1}'s, Roll again</button>
                    {:else}
                        <button class="game-button game-button-primary" class:action-primary={primaryAction === 'roll'} onclick={onRollDice}>Roll Dice</button>
                    {/if}
                {/if}

                {#if isCurrentPlayerEliminated && !isGameCompleted}
                    <!-- Show Leave button for eliminated players (only if game not completed) -->
                    <button
                        class="game-button game-button-primary"
                        onclick={handleLeave}
                    >
                        Leave
                    </button>
                {:else if !isGameCompleted && currentTurnSlotIndex === playerSlotIndex && gameState.hasRolled && onEndTurn}
                    <button
                        class="game-button game-button-primary"
                        class:disabled={isEndTurnDisabled}
                        class:action-primary={primaryAction === 'end-turn'}
                        disabled={isEndTurnDisabled}
                        onclick={onEndTurn}
                    >
                        End Turn
                    </button>
                {/if}
            </div>

            <!-- Trade and Bankruptcy buttons - always visible for current player, positioned in lower right -->
            {#if currentTurnSlotIndex === playerSlotIndex && !isCurrentPlayerEliminated && !isGameCompleted}
                <div class="game-info-bottom-buttons">
                    {#if onTrade}
                        <button
                            class="game-button game-button-trade"
                            title="Trade properties and money with other players"
                            onclick={onTrade}
                            disabled={hasPendingAction || isProcessingDice}
                        >
                            Trade
                        </button>
                    {/if}
                    {#if onBankrupt}
                        <button
                            class="game-button game-button-bankrupt"
                            title="Click this when you have no more money and assets, or if you just want to quit"
                            onclick={handleBankruptcyClick}
                            disabled={hasPendingAction || isProcessingDice}
                        >
                            <svg class="bankruptcy-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
                                {@html bankruptcyIconContent}
                            </svg>
                        </button>
                    {/if}
                    <FeedbackButton onclick={() => showFeedbackDialog = true} />
                </div>
            {/if}
        </div>
    </div>
    {#if gameState}
        <PlayerEventLog {gameState} />
    {/if}
</div>

{#if onBankrupt}
    <BankruptcyConfirmModal
        isOpen={showBankruptcyModal}
        onConfirm={handleBankruptcyConfirm}
        onCancel={handleBankruptcyCancel}
    />
{/if}

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Galactopoly™"
    gameVersion={VERSION}
    playerName={myPlayerName}
    onclose={() => showFeedbackDialog = false}
/>

<CreditChangeFloatingText bind:this={creditChangeFloatingText} {gameState} />

<style>
    .game-info-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        background-color: rgba(15, 23, 42, 0.7);
        backdrop-filter: blur(8px);
        border: clamp(0.5px, 0.2vmin, 1px) solid rgba(203, 213, 225, 0.2);
        border-radius: clamp(0.25rem, 0.8vmin, 0.5rem);
        padding: clamp(0.2rem, 1.8vw, 4rem);
        width: 100%;
        max-width: 90%;
    }

    .game-info-content {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 1.5rem;
        width: 100%;
        justify-content: space-between;
    }

    .game-info-stats {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex: 1;
    }


    .game-info-right {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.1rem;
        flex: 1;
        position: relative;
    }

    .dice-display-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.1rem;
        padding: 0 0;
    }

    .dice-svg {
        display: block;
        width: clamp(40px, 8vw, 120px);
        height: auto;
    }

    .game-info-actions {
        display: flex;
        justify-content: center;
        gap: 0.1rem;
        flex-wrap: wrap;
        margin-bottom: clamp(2rem, 5vw, 3rem);
    }

    /* On small screens, ensure enough space for bottom buttons */
    @media (max-width: 768px) {
        .game-info-actions {
            margin-bottom: clamp(2.5rem, 6vw, 3.5rem);
        }
    }

    .game-button {
        padding: 0.4rem 0.6rem;
        border-radius: 0.375rem;
        font-weight: 600;
        font-size: clamp(0.6rem, 1.1vmin, 0.9rem);
        cursor: pointer;
        border: none;
        transition: all 0.2s;
        text-shadow: none;
    }

    .game-button-primary {
        background-color: #2563eb;
        color: white;
    }

    .game-button-primary:hover {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
    }

    .game-button-primary:active {
        transform: translateY(0);
    }

    .game-button-primary:disabled,
    .game-button-primary.disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-primary:disabled:hover,
    .game-button-primary.disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }

    .game-button-primary.action-primary {
        animation: action-pulse-glow 2s ease-in-out infinite;
    }

    .game-button-primary.action-primary:disabled {
        animation: none;
    }

    @keyframes action-pulse-glow {
        0%, 100% {
            box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
        }
        50% {
            box-shadow: 0 0 20px rgba(37, 99, 235, 0.8), 0 0 30px rgba(37, 99, 235, 0.5);
        }
    }

    .game-button-bankrupt {
        padding: clamp(0.1rem, 0.4vw, 0.2rem);
        border-radius: clamp(0.25rem, 0.8vmin, 0.375rem);
        background-color: #dc2626;
        color: white;
        border: none;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        width: clamp(0.6rem, 3vw, 2rem);
        height: clamp(0.6rem, 3vw, 2rem);
        min-width: 0.6rem;
        min-height: 0.6rem;
    }

    .game-button-bankrupt:hover {
        background-color: #b91c1c;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(220, 38, 38, 0.4);
    }

    .game-button-bankrupt:active {
        transform: translateY(0);
    }

    .game-button-bankrupt:disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-bankrupt:disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }

    .game-info-bottom-buttons {
        position: absolute;
        bottom: clamp(0.1rem, 0.4vw, 0.2rem);
        right: clamp(0.1rem, 0.4vw, 0.2rem);
        display: flex;
        gap: clamp(0.2rem, 0.6vw, 0.4rem);
        align-items: center;
    }

    .game-button-trade {
        padding: clamp(0.2rem, 0.6vw, 0.4rem) clamp(0.4rem, 1vw, 0.6rem);
        border-radius: clamp(0.25rem, 0.8vmin, 0.375rem);
        background-color: #2563eb;
        color: white;
        border: none;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: clamp(0.5rem, 1.2vw, 0.75rem);
        font-weight: 600;
        white-space: nowrap;
    }

    .game-button-trade:hover {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
    }

    .game-button-trade:active {
        transform: translateY(0);
    }

    .game-button-trade:disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-trade:disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }

    .bankruptcy-icon {
        width: 100%;
        height: 100%;
        stroke: currentColor;
        fill: none;
        display: block;
    }
</style>
