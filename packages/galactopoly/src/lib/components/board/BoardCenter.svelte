<script lang="ts">
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import BoardCenterPanel from './BoardCenterPanel.svelte';

    interface Props {
        gameState: GalactopolyGameStateData | null;
        playerSlotIndex: number;
        currentTurnSlotIndex?: number;
        onRollDice: (() => void) | null;
        onEndTurn: (() => void) | null;
        onJailAction: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
        diceValues: number[];
        diceColor: string;
        showDice: boolean;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
        isProcessingEndTurn?: boolean;
    }

    let {
        gameState,
        playerSlotIndex,
        currentTurnSlotIndex,
        onRollDice,
        onEndTurn,
        onJailAction,
        diceValues,
        diceColor,
        showDice,
        hasPendingAction = false,
        isProcessingDice = false,
        isProcessingEndTurn = false
    }: Props = $props();
</script>

<div class="board-center">
    <div class="center-content">
        {#if gameState}
            <BoardCenterPanel
                {gameState}
                {playerSlotIndex}
                currentTurnSlotIndex={currentTurnSlotIndex ?? gameState.currentPlayerSlot}
                {onRollDice}
                {onEndTurn}
                {onJailAction}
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
        align-items: stretch;
        justify-content: center;
        align-self: stretch;
        container-type: size;
        background: transparent;
        border-radius: 0.25rem;
        min-height: 0;
        position: relative;
        overflow: hidden;
        padding: clamp(0rem, 0.5vmin, 0.5rem);
    }

    .center-content {
        color: #cbd5e1;
        position: relative;
        z-index: 1;
        text-shadow:
            0 0 20px rgba(139, 92, 246, 0.5),
            0 0 40px rgba(59, 130, 246, 0.3);
        display: flex;
        flex-direction: column;
        align-items: stretch;
        width: 100%;
        height: 100%;
        min-height: 0;
    }
</style>
