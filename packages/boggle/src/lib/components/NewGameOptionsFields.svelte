<script lang="ts">
    import {
        BOARD_SIZES,
        MAX_PLAYERS,
        MAX_ROUND_DURATION_MINUTES,
        MIN_PLAYERS,
        MIN_ROUND_DURATION_MINUTES,
        type BoardSize
    } from '#lib/game/constants.js';

    interface Props {
        maxPlayers: number;
        boardSize: BoardSize;
        roundDurationMinutes: number;
        layout?: 'stack' | 'row';
    }

    let {
        maxPlayers = $bindable(),
        boardSize = $bindable(),
        roundDurationMinutes = $bindable(),
        layout = 'stack'
    }: Props = $props();
</script>

<div class:row={layout === 'row'} class:stack={layout === 'stack'}>
    <label>
        Human player seats
        <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
    </label>
    <label>
        Board size
        <select bind:value={boardSize}>
            {#each BOARD_SIZES as size (size)}
                <option value={size}>{size}×{size}</option>
            {/each}
        </select>
    </label>
    <label>
        Round duration (minutes)
        <input
            type="number"
            min={MIN_ROUND_DURATION_MINUTES}
            max={MAX_ROUND_DURATION_MINUTES}
            bind:value={roundDurationMinutes}
        />
    </label>
</div>

<style>
    .stack {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-bottom: 0.75rem;
    }

    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    input,
    select {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #09090b;
        color: #fafafa;
    }
</style>
