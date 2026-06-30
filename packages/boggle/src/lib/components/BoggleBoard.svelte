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
        gap: clamp(0.25rem, 1.5vw, 0.5rem);
        width: 100%;
    }

    .row {
        display: grid;
        grid-template-columns: repeat(var(--board-size, 4), 1fr);
        gap: clamp(0.25rem, 1.5vw, 0.5rem);
    }

    .cell {
        container-type: inline-size;
        aspect-ratio: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(145deg, #27272a, #18181b);
        border: 2px solid #52525b;
        border-radius: 0.75rem;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }

    .letter {
        font-size: clamp(1.75rem, 56cqi, 6rem);
        font-weight: 800;
        line-height: 1;
        letter-spacing: 0.02em;
        color: #ffffff;
        text-transform: uppercase;
    }
</style>
