<script lang="ts">
    import { BOARD_SIZE, letterValue, type Premium } from '$lib/game/constants';
    import type { BoardCell, PlacementTile, Tile } from '$lib/game/types';

    interface DraftCell {
        tile: Tile;
        blankAs?: string;
    }

    interface Props {
        board: BoardCell[][];
        premiums: Premium[][];
        draft: Record<string, DraftCell>;
        preview?: PlacementTile[] | null;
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

    const previewKeys = $derived(new Set((preview ?? []).map(p => `${p.row},${p.col}`)));

    function premiumLabel(p: Premium): string {
        if (!p) return '';
        return p;
    }

    function displayAt(r: number, c: number): { letter: string; isBlank: boolean; drafted: boolean; ghost: boolean } | null {
        const key = `${r},${c}`;
        const d = draft[key];
        if (d) {
            return {
                letter: d.tile.letter === ' ' ? (d.blankAs ?? '?') : d.tile.letter,
                isBlank: d.tile.letter === ' ',
                drafted: true,
                ghost: false
            };
        }
        const cell = board[r][c];
        if (cell.letter) {
            return { letter: cell.letter, isBlank: cell.isBlank, drafted: false, ghost: false };
        }
        const prev = preview?.find(p => p.row === r && p.col === c);
        if (prev) {
            return {
                letter: prev.blankAs ?? '·',
                isBlank: !!prev.blankAs,
                drafted: false,
                ghost: true
            };
        }
        return null;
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
            {@const shown = displayAt(r, c)}
            {@const isCenter = r === 7 && c === 7}
            <button
                type="button"
                class="cell"
                class:dl={prem === 'DL'}
                class:tl={prem === 'TL'}
                class:dw={prem === 'DW'}
                class:tw={prem === 'TW'}
                class:preview={previewKeys.has(`${r},${c}`)}
                data-testid={`babble-cell-${r}-${c}`}
                ondragover={handleDragOver}
                ondrop={e => handleDrop(e, r, c)}
                onclick={() => onCellClick?.(r, c)}
            >
                {#if shown}
                    <span class="tile" class:draft={shown.drafted} class:ghost={shown.ghost} class:blank={shown.isBlank}>
                        {shown.letter}
                        {#if !shown.ghost}
                            <span class="val">{letterValue(shown.letter, shown.isBlank)}</span>
                        {/if}
                    </span>
                {:else if isCenter}
                    <span class="star">★</span>
                {:else if prem}
                    <span class="prem">{premiumLabel(prem)}</span>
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
        border: 1px solid #22d3ee44;
        border-radius: 0.75rem;
        box-shadow: 0 0 40px #22d3ee22;
        box-sizing: border-box;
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
        font-size: clamp(0.4rem, 1.4vw, 0.75rem);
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
        outline: 1px solid #a3e63588;
    }

    .prem {
        opacity: 0.55;
        font-weight: 700;
        letter-spacing: 0.02em;
    }

    .star {
        color: #22d3ee;
        font-size: 0.75rem;
    }

    .tile {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        background: linear-gradient(160deg, #1e293b, #0f172a);
        color: #e2e8f0;
        font-weight: 800;
        font-size: clamp(0.55rem, 2.2vw, 1.15rem);
        border-radius: 3px;
        border: 1px solid #22d3ee66;
        position: relative;
        text-shadow: 0 0 8px #22d3ee55;
    }

    .tile.draft {
        border-color: #a3e635;
        box-shadow: 0 0 8px #a3e63555;
    }

    .tile.ghost {
        opacity: 0.45;
        border-style: dashed;
    }

    .tile.blank {
        color: #fbbf24;
    }

    .val {
        position: absolute;
        right: 1px;
        bottom: 0;
        font-size: 0.45em;
        font-weight: 600;
        opacity: 0.8;
    }
</style>
