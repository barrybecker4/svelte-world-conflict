<script lang="ts">
    import { applyCellTap, pathIndex, type BoardCell } from '$lib/game/boardPath';

    interface Props {
        grid: string[][];
        interactive?: boolean;
        disabled?: boolean;
        selectedPath?: BoardCell[];
        onpathchange?: (path: BoardCell[]) => void;
    }

    let {
        grid,
        interactive = false,
        disabled = false,
        selectedPath = [],
        onpathchange
    }: Props = $props();

    const size = $derived(grid.length);

    function handleCellClick(r: number, c: number) {
        if (!interactive || disabled || !onpathchange) return;
        onpathchange(applyCellTap(selectedPath, r, c, size));
    }
</script>

<div class="board" data-testid="boggle-board" style:--board-size={size}>
    {#each grid as row, r}
        {#each row as cell, c}
            {@const pathIdx = pathIndex(selectedPath, r, c)}
            {@const isSelected = pathIdx >= 0}
            {#if interactive}
                <button
                    type="button"
                    class="cell interactive"
                    class:selected={isSelected}
                    class:last-selected={isSelected && pathIdx === selectedPath.length - 1}
                    disabled={disabled}
                    aria-label="{cell}{isSelected ? `, letter ${pathIdx + 1} in word` : ''}"
                    data-testid="boggle-cell-{r}-{c}"
                    onclick={() => handleCellClick(r, c)}
                >
                    <span class="letter">{cell}</span>
                </button>
            {:else}
                <div class="cell" data-testid="boggle-cell-{r}-{c}">
                    <span class="letter">{cell}</span>
                </div>
            {/if}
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

    .cell.interactive {
        padding: 0;
        cursor: pointer;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
        transition:
            background 0.12s ease,
            border-color 0.12s ease,
            box-shadow 0.12s ease;
    }

    .cell.interactive:not(:disabled):hover {
        border-color: #71717a;
    }

    .cell.interactive:not(:disabled):active {
        transform: scale(0.97);
    }

    .cell.interactive:focus-visible {
        outline: 2px solid var(--game-accent-primary, #a78bfa);
        outline-offset: 2px;
    }

    .cell.interactive:disabled {
        cursor: not-allowed;
        opacity: 0.65;
    }

    .cell.selected {
        background: linear-gradient(145deg, #3f3f46, #27272a);
        border-color: var(--game-accent-primary, #a78bfa);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.12),
            0 0 0 1px color-mix(in srgb, var(--game-accent-primary, #a78bfa) 35%, transparent);
    }

    .cell.last-selected {
        background: linear-gradient(145deg, #52525b, #3f3f46);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.16),
            0 0 0 2px var(--game-accent-primary, #a78bfa);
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
        pointer-events: none;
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
