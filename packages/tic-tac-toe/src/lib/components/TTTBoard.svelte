<script lang="ts">
    import type { TTTState } from '$lib/game/types';
    import { getWinningLine } from '$lib/game/logic';

    interface PlayerInfo {
        slotIndex: number;
        name: string;
    }

    interface Props {
        state: TTTState;
        mySlotIndex: number;
        players?: PlayerInfo[];
        disabled?: boolean;
        onPlace: (cell: number) => void;
    }

    let { state, mySlotIndex, players, disabled = false, onPlace }: Props = $props();

    const canPlay = $derived(
        !disabled &&
            state.winner === null &&
            state.currentPlayer === mySlotIndex
    );

    const winningLine = $derived(
        state.winner !== null && state.winner !== 'draw'
            ? getWinningLine(state.board)
            : null
    );

    const isWinner = $derived(
        state.winner !== null && state.winner !== 'draw' && state.winner === mySlotIndex
    );
    const isLoser = $derived(
        state.winner !== null && state.winner !== 'draw' && state.winner !== mySlotIndex
    );
    const winnerMark = $derived(state.winner === 0 ? 'X' : state.winner === 1 ? 'O' : '');
    const winnerName = $derived(
        state.winner !== null && state.winner !== 'draw'
            ? (players?.find((p) => p.slotIndex === state.winner)?.name ?? 'Opponent')
            : ''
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
            {:else if isWinner}
                <span class="trophy" aria-hidden="true">🏆</span> You won!
            {:else if isLoser && players?.length}
                You lose. {winnerName} ({winnerMark}) won.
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
                class:winning-cell={winningLine !== null && winningLine.includes(i)}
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
    .result .trophy {
        margin-right: 0.25rem;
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
    .cell.winning-cell {
        font-weight: 900;
        box-shadow: 0 0 12px 2px rgba(34, 197, 94, 0.6), inset 0 0 0 1px rgba(34, 197, 94, 0.3);
        border-color: #22c55e;
        background: #1e293b;
    }
</style>
