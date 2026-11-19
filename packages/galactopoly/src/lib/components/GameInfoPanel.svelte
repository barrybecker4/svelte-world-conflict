<script lang="ts">
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import { AudioButton, FeedbackButton, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import OwnedPropertiesList from './info-panel/OwnedPropertiesList.svelte';
    import BankruptcyIcon from './board/icons/BankruptcyIcon.svg?raw';
    import { extractSvgContent } from '#lib/utils/svgUtils.js';
    import { useNegativeCreditsTimer } from '#lib/composables/useNegativeCreditsTimer.js';

    interface Props {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        onBankrupt?: (() => void) | null;
        onShowInstructions?: (() => void) | null;
        onOpenBankruptcyConfirm?: (() => void) | null;
        onOpenFeedback?: (() => void) | null;
        onTrade?: (() => void) | null;
        onPropertyHover?: ((propertyId: number | null) => void) | null;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
    }

    let {
        gameState,
        playerSlotIndex,
        onBankrupt = null,
        onShowInstructions = null,
        onOpenBankruptcyConfirm = null,
        onOpenFeedback = null,
        onTrade = null,
        onPropertyHover = null,
        hasPendingAction = false,
        isProcessingDice = false
    }: Props = $props();

    const currentTurnSlotIndex = $derived(gameState.currentPlayerSlot);

    const isCurrentPlayerEliminated = $derived((gameState.eliminatedPlayers || []).includes(playerSlotIndex));

    const isGameCompleted = $derived(gameState.status === 'COMPLETED');

    const bankruptcyIconContent = $derived(extractSvgContent(BankruptcyIcon));

    const timerInfo = $derived.by(() => useNegativeCreditsTimer(gameState, currentTurnSlotIndex, playerSlotIndex));
    const hasNegativeCredits = $derived(timerInfo.hasNegativeCredits);

    let currentTime = $state(Date.now());

    const timeRemaining = $derived.by(() => {
        const timer = timerInfo.negativeCreditsTimer;
        if (!timer) return null;
        const elapsed = currentTime - timer;
        return Math.max(0, timerInfo.NEGATIVE_CREDITS_TIMEOUT_MS - elapsed);
    });

    let timerUpdateInterval: ReturnType<typeof setInterval> | null = $state(null);
    let hasTriggeredBankruptcy = $state(false);
    let lastTimerValue = $state<number | null>(null);

    $effect(() => {
        if (hasNegativeCredits && timerInfo.negativeCreditsTimer) {
            if (lastTimerValue !== timerInfo.negativeCreditsTimer) {
                hasTriggeredBankruptcy = false;
                lastTimerValue = timerInfo.negativeCreditsTimer;
            }

            timerUpdateInterval = setInterval(() => {
                currentTime = Date.now();
            }, 1000);
        } else {
            if (timerUpdateInterval) {
                clearInterval(timerUpdateInterval);
                timerUpdateInterval = null;
            }
            hasTriggeredBankruptcy = false;
            lastTimerValue = null;
        }

        return () => {
            if (timerUpdateInterval) {
                clearInterval(timerUpdateInterval);
            }
        };
    });

    $effect(() => {
        if (currentTurnSlotIndex === playerSlotIndex && hasNegativeCredits && timerInfo.negativeCreditsTimer) {
            const remaining = timeRemaining;
            if (remaining !== null && remaining <= 0 && !hasTriggeredBankruptcy) {
                hasTriggeredBankruptcy = true;
                onBankrupt?.();
            }
        }
    });

    const showTradeButton = $derived(
        onTrade && currentTurnSlotIndex === playerSlotIndex && !isCurrentPlayerEliminated && !isGameCompleted
    );

    const showBankruptcyButton = $derived(onBankrupt && !isCurrentPlayerEliminated && !isGameCompleted);
</script>

<div class="side-nav-panel">
    <h1 class="game-title">{isGameCompleted ? 'Game over' : 'Galactopoly'}</h1>

    <div class="properties-section">
        <OwnedPropertiesList {gameState} {playerSlotIndex} {onPropertyHover} />
    </div>

    {#if showTradeButton}
        <button
            class="trade-button"
            title="Trade properties and money with other players"
            onclick={onTrade}
            disabled={hasPendingAction || isProcessingDice}
        >
            Trade
        </button>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if showBankruptcyButton}
            <span class="bankruptcy-icon-btn">
                <IconButton
                    title="Declare bankruptcy"
                    variant="danger"
                    onclick={() => onOpenBankruptcyConfirm?.()}
                    disabled={hasPendingAction || isProcessingDice}
                    data-testid="resign-btn"
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        preserveAspectRatio="xMidYMid meet"
                    >
                        {@html bankruptcyIconContent}
                    </svg>
                </IconButton>
            </span>
        {/if}
        <FeedbackButton onclick={() => onOpenFeedback?.()} />
    </div>
</div>

<style>
    .trade-button {
        width: 100%;
        margin-bottom: 0.75rem;
        padding: 0.625rem 1rem;
        border-radius: 0.375rem;
        background-color: #2563eb;
        color: white;
        border: none;
        cursor: pointer;
        font-size: 0.9rem;
        font-weight: 600;
        transition: all 0.2s;
        flex-shrink: 0;
    }

    .trade-button:hover:not(:disabled) {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
    }

    .trade-button:disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .bankruptcy-icon-btn :global(svg) {
        width: 1.25rem;
        height: 1.25rem;
        stroke: currentColor;
        fill: none;
        display: block;
    }
</style>
