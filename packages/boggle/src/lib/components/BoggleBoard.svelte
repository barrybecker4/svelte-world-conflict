<script lang="ts">
    interface Props {
        grid: string[][];
    }

    let { grid }: Props = $props();

    const size = $derived(grid.length);
</script>

<div class="board" data-testid="boggle-board" style:--board-size={size}>
    {#each grid as row, r}
        <div class="row">
            {#each row as cell, c}
                <div class="cell" data-testid="boggle-cell-{r}-{c}">
                    <span class="letter">{cell}</span>
                </div>
            {/each}
        </div>
    {/each}
</div>

<style>
    .board {
        display: grid;
        gap: var(--board-gap, clamp(0.2rem, 1.2vw, 0.5rem));
        width: min(100%, var(--board-max, 100%));
        aspect-ratio: 1;
        margin-inline: auto;
    }

    .row {
        display: grid;
        grid-template-columns: repeat(var(--board-size, 4), 1fr);
        gap: var(--board-gap, clamp(0.2rem, 1.2vw, 0.5rem));
        min-height: 0;
    }

    .cell {
        container-type: inline-size;
        aspect-ratio: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: linear-gradient(145deg, #27272a, #18181b);
        border: clamp(1px, 0.35cqi, 2px) solid #52525b;
        border-radius: clamp(0.3rem, 12cqi, 0.75rem);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }

    .letter {
        font-size: clamp(0.75rem, 48cqi, 6rem);
        font-weight: 800;
        line-height: 1;
        letter-spacing: 0.01em;
        color: #ffffff;
        text-transform: uppercase;
        max-width: 100%;
        text-align: center;
    }
</style>
