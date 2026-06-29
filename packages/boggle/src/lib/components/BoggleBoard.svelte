<script lang="ts">
    interface Props {
        grid: string[][];
    }

    let { grid }: Props = $props();
</script>

<div class="board" data-testid="boggle-board">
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
        gap: 0.5rem;
        width: min(100%, 22rem);
        margin: 0 auto;
    }

    .row {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 0.5rem;
    }

    .cell {
        aspect-ratio: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(145deg, #27272a, #18181b);
        border: 2px solid #3f3f46;
        border-radius: 0.75rem;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
    }

    .letter {
        font-size: clamp(1.25rem, 4vw, 1.75rem);
        font-weight: 700;
        letter-spacing: 0.02em;
        color: #fafafa;
        text-transform: uppercase;
    }
</style>
