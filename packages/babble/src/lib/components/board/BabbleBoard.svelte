<script lang="ts">
    import './babble-tile.css';
    import { BOARD_SIZE, CENTER, letterValue, type Premium } from '#lib/game/constants.js';
    import {
        buildPreviewMap,
        displayAt,
        premiumTitle,
        type CellDisplay
    } from '#lib/game/ui/displayCell.js';
    import type { HintPreviewCell } from '#lib/game/hints/hintPreview.js';
    import type { BoardCell, DraftCell } from '#lib/game/types.js';

    interface Props {
        board: BoardCell[][];
        premiums: Premium[][];
        draft: Record<string, DraftCell>;
        preview?: HintPreviewCell[] | null;
        onCellDrop?: (row: number, col: number) => void;
        onCellClick?: (row: number, col: number) => void;
    }

    let {
        board,
        premiums,
        draft = {},
        preview = null,
        onCellDrop,
        onCellClick
    }: Props = $props();

    const previewByKey = $derived(buildPreviewMap(preview));

    function shownAt(r: number, c: number): CellDisplay | null {
        return displayAt(r, c, board, draft, previewByKey);
    }

    function handleDragOver(e: DragEvent) {
        e.preventDefault();
    }

    function handleDrop(e: DragEvent, row: number, col: number) {
        e.preventDefault();
        onCellDrop?.(row, col);
    }
</script>

<div class="board" data-testid="babble-board" style="--n: {BOARD_SIZE}">
    {#each board as row, r (r)}
        {#each row as _cell, c (c)}
            {@const prem = premiums[r][c]}
            {@const shown = shownAt(r, c)}
            {@const isCenter = r === CENTER && c === CENTER}
            <button
                type="button"
                class="cell"
                class:dl={prem === 'DL'}
                class:tl={prem === 'TL'}
                class:dw={prem === 'DW'}
                class:tw={prem === 'TW'}
                class:preview={previewByKey.has(`${r},${c}`)}
                data-no-ui-click-sound
                data-testid={`babble-cell-${r}-${c}`}
                title={shown ? undefined : premiumTitle(prem)}
                ondragover={handleDragOver}
                ondrop={e => handleDrop(e, r, c)}
                onclick={() => onCellClick?.(r, c)}
            >
                {#if shown}
                    <span
                        class="babble-tile babble-tile--board"
                        class:draft={shown.drafted}
                        class:ghost={shown.ghost}
                        class:blank={shown.isBlank}
                    >
                        {shown.letter}
                        {#if !shown.ghost}
                            <span class="babble-tile-val"
                                >{letterValue(shown.letter, shown.isBlank)}</span
                            >
                        {/if}
                    </span>
                {:else if isCenter}
                    <span class="star">★</span>
                {:else if prem}
                    <span class="prem">{prem}</span>
                {/if}
            </button>
        {/each}
    {/each}
</div>

<style>
    .board {
        display: grid;
        grid-template-columns: repeat(var(--n), minmax(0, 1fr));
        gap: 2px;
        width: var(--board-max, min(96vw, 560px));
        max-width: 100%;
        aspect-ratio: 1;
        flex-shrink: 0;
        padding: 6px;
        background: linear-gradient(145deg, #0a0f14, #111827);
        border: 1px solid color-mix(in srgb, var(--game-accent-primary, #22d3ee) 27%, transparent);
        border-radius: 0.75rem;
        box-shadow: 0 0 40px color-mix(in srgb, var(--game-accent-primary, #22d3ee) 13%, transparent);
        box-sizing: border-box;
        container-type: inline-size;
        container-name: babble-board;
    }

    .cell {
        position: relative;
        border: none;
        border-radius: 3px;
        background: #0f172a;
        padding: 0;
        min-width: 0;
        min-height: 0;
        cursor: pointer;
        color: #94a3b8;
        /* Premium labels (DL/DW/TL/TW) inherit this; sized vs board width. */
        font-size: clamp(0.55rem, 3.6cqi, 1.45rem);
        transition: filter 0.08s ease;
    }

    .cell:active {
        filter: brightness(1.25);
    }

    .cell.dl {
        background: #164e6355;
    }
    .cell.tl {
        background: #1d4ed855;
    }
    .cell.dw {
        background: #9f123955;
    }
    .cell.tw {
        background: #b91c1c66;
    }
    .cell.preview {
        outline: 1px solid color-mix(in srgb, var(--game-accent-secondary, #a3e635) 53%, transparent);
    }

    .prem {
        opacity: 0.7;
        font-weight: 700;
        letter-spacing: 0.02em;
        line-height: 1;
    }

    .star {
        color: var(--game-accent-primary, #22d3ee);
        font-size: clamp(0.75rem, 4.8cqi, 2.2rem);
        line-height: 1;
    }

    .cell:has(.babble-tile:hover) {
        z-index: 2;
    }

    :global(.babble-tile--board) {
        width: 100%;
        height: 100%;
        border-radius: 3px;
        /* High max so large boards keep filling most of each cell. */
        font-size: clamp(0.75rem, 5.5cqi, 2.85rem);
        transition: transform 150ms ease;
    }

    :global(.babble-tile--board:hover) {
        transform: scale(1.2);
    }
</style>
