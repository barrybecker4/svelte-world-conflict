<script lang="ts">
    interface Props {
        grid: string[][];
    }

    let { grid }: Props = $props();

    const size = $derived(grid.length);
</script>

<div class="board" data-testid="boggle-board" style:--board-size={size}>
    {#each grid as row, r}
        {#each row as cell, c}
            <div class="cell" data-testid="boggle-cell-{r}-{c}">
                <span class="letter">{cell}</span>
            </div>
        {/each}
    {/each}
</div>

<style>
    .board {
        --board-gap: clamp(0.15rem, 1vw, 0.4rem);
        display: grid;
        grid-template-columns: repeat(var(--board-size, 4), minmax(0, 1fr));
        gap: var(--board-gap);
        flex-shrink: 0;
        width: var(--board-max, 100%);
        max-width: min(
            var(--board-max, 100%),
            calc(100svw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))
        );
        aspect-ratio: 1;
        margin-inline: auto;
        box-sizing: border-box;
    }

    .cell {
        container-type: inline-size;
        aspect-ratio: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: linear-gradient(145deg, #27272a, #18181b);
        border: 1px solid #52525b;
        border-radius: clamp(0.25rem, 3vw, 0.75rem);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }

    .letter {
        font-size: clamp(0.7rem, 48cqi, 3.5rem);
        font-weight: 800;
        line-height: 1;
        letter-spacing: 0;
        color: #ffffff;
        text-transform: uppercase;
        max-width: 100%;
        text-align: center;
        overflow: hidden;
    }

    @media (min-width: 1025px) {
        .board {
            --board-gap: 0.4rem;
        }

        .letter {
            font-size: clamp(1rem, 48cqi, 4.5rem);
        }
    }
</style>
