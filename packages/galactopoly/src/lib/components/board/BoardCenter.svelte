<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import GameInfoPanel from './GameInfoPanel.svelte';

    interface Props {
        gameState: GalactopolyGameStateData | null;
        playerSlotIndex: number;
        currentTurnSlotIndex?: number;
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
</script>

<div class="board-center">
    <div class="center-content">
        <div class="center-title">Galactopoly</div>
        {#if gameState}
            <GameInfoPanel
                {gameState}
                {playerSlotIndex}
                currentTurnSlotIndex={currentTurnSlotIndex ?? gameState.currentPlayerSlot}
                {onRollDice}
                {onEndTurn}
                {onJailAction}
                {onBankrupt}
                {onTrade}
                {diceValues}
                {diceColor}
                {showDice}
                {hasPendingAction}
                {isProcessingDice}
                {isProcessingEndTurn}
            />
        {/if}
    </div>
</div>

<style>
    .board-center {
        flex: 1;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        align-self: stretch;
        container-type: size;
        background:
            radial-gradient(circle at 20% 30%, rgba(139, 92, 246, 0.3) 0%, transparent 50%),
            radial-gradient(circle at 80% 70%, rgba(59, 130, 246, 0.3) 0%, transparent 50%),
            radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.2) 0%, transparent 70%),
            linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%);
        border-radius: 0.25rem;
        min-height: 0;
        position: relative;
        overflow: hidden;
        padding: clamp(0rem, 1.1vmin, 2rem) clamp(0rem, 1vmin, 2rem);
    }

    .board-center::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background-image:
            radial-gradient(2px 2px at 15% 25%, rgba(255, 255, 255, 0.9), transparent),
            radial-gradient(1.5px 1.5px at 25% 45%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(2px 2px at 35% 15%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 45% 60%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 55% 35%, rgba(255, 255, 255, 0.9), transparent),
            radial-gradient(1.5px 1.5px at 65% 75%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(2px 2px at 75% 20%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 85% 55%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 20% 80%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(1.5px 1.5px at 40% 90%, rgba(255, 255, 255, 0.5), transparent),
            radial-gradient(2px 2px at 60% 85%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 80% 70%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(1.5px 1.5px at 10% 50%, rgba(255, 255, 255, 0.5), transparent),
            radial-gradient(2px 2px at 90% 40%, rgba(255, 255, 255, 0.7), transparent),
            radial-gradient(1px 1px at 30% 10%, rgba(255, 255, 255, 0.4), transparent),
            radial-gradient(1.5px 1.5px at 70% 95%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 50% 5%, rgba(255, 255, 255, 0.8), transparent),
            radial-gradient(1px 1px at 95% 15%, rgba(255, 255, 255, 0.5), transparent);
        background-size: 100% 100%;
        opacity: 0.7;
        animation: twinkle 8s ease-in-out infinite;
    }

    @keyframes twinkle {
        0%, 100% {
            opacity: 0.6;
            transform: scale(1);
        }
        50% {
            opacity: 0.8;
            transform: scale(1.1);
        }
    }

    .center-content {
        text-align: center;
        color: #cbd5e1;
        position: relative;
        z-index: 1;
        text-shadow: 0 0 20px rgba(139, 92, 246, 0.5), 0 0 40px rgba(59, 130, 246, 0.3);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.0rem;
        width: 100%;
        padding: 0 clamp(0rem, 2vmin, 2rem);
    }

    .center-title {
        font-size: clamp(1.2rem, min(4vw, 4vh), 7rem);
        font-weight: bold;
        background: linear-gradient(135deg, #a78bfa 0%, #60a5fa 50%, #a78bfa 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        background-size: 200% 200%;
        animation: gradient-shift 3s ease infinite;
        padding: clamp(0rem, 3vmin, 1.5rem);
    }

    @keyframes gradient-shift {
        0%, 100% {
            background-position: 0% 50%;
        }
        50% {
            background-position: 100% 50%;
        }
    }
</style>

