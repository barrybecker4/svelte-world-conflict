<script lang="ts">
    import type { TTTState } from '$lib/game/types';

    interface Props {
        state: TTTState;
        mySlotIndex: number;
        disabled?: boolean;
        onPlace: (cell: number) => void;
    }

    let { state, mySlotIndex, disabled = false, onPlace }: Props = $props();

    const canPlay = $derived(
        !disabled &&
            state.winner === null &&
            state.currentPlayer === mySlotIndex
    );

    function handleClick(index: number) {
        if (!canPlay || state.board[index] !== '') return;
        onPlace(index);
    }
</script>

<div class="board-container">
    {#if state.winner !== null}
        <p class="result">
            {#if state.winner === 'draw'}
                Draw!
            {:else}
                {state.winner === 0 ? 'X' : 'O'} wins!
            {/if}
        </p>
    {:else}
        <p class="turn">Turn: {state.currentPlayer === 0 ? 'X' : 'O'}</p>
    {/if}
    <div class="board">
        {#each state.board as cell, i}
            <button
                type="button"
                class="cell"
                class:playable={canPlay && cell === ''}
                disabled={cell !== '' || !canPlay}
                onclick={() => handleClick(i)}
            >
                {cell || '\u00A0'}
            </button>
        {/each}
    </div>
</div>

<style>
    .board-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
    }
    .result,
    .turn {
        margin: 0;
        font-size: 1.25rem;
    }
    .board {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 4px;
        width: min(280px, 90vw);
    }
    .cell {
        aspect-ratio: 1;
        font-size: 2rem;
        font-weight: 700;
        border: 2px solid #475569;
        background: #1e293b;
        color: #f1f5f9;
        border-radius: 6px;
        cursor: default;
    }
    .cell.playable {
        cursor: pointer;
    }
    .cell.playable:hover {
        background: #334155;
    }
</style>
