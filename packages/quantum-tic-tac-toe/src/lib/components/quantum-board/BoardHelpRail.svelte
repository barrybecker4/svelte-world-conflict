<script lang="ts">
    interface Props {
        canPickSpooky: boolean;
        selectedCell: number | null;
        loopClosingSecondCells: number[];
        /** Count of empty squares that form a legal spooky pair with the selected first square. */
        legalSecondFromFirstCount: number;
        classicalOpenCellCount: number;
        legalSpookyPairCount: number;
        inRail?: boolean;
    }

    let {
        canPickSpooky,
        selectedCell,
        loopClosingSecondCells,
        legalSecondFromFirstCount,
        classicalOpenCellCount,
        legalSpookyPairCount,
        inRail = false
    }: Props = $props();
</script>

<div class="board-help" class:board-help--in-rail={inRail} role="note">
    <p>
        <strong>Links</strong> — matching numbers are one move; each curve joins that move’s two squares.
    </p>
    <p>
        <strong>Loops</strong> — a loop appears when your <em>new</em> link connects two squares that were
        <em>already</em> joined by a chain of other links. This includes placing a second link on the same pair of squares
        (the smallest loop). When a loop forms, the board collapses.
    </p>
    {#if canPickSpooky && selectedCell !== null}
        {#if classicalOpenCellCount <= 1}
            <p class="help-warm">
                You need <strong>two</strong> squares without a locked (large) mark to place a link. Only {classicalOpenCellCount ===
                0
                    ? 'none are'
                    : 'one is'} open here, so no move is possible. The game should end on refresh (draw if no row wins).
            </p>
        {:else if legalSpookyPairCount === 0}
            <p class="help-warm">
                No legal linked pairs are left from this position; the game should finish when it syncs.
            </p>
        {:else if legalSecondFromFirstCount === 0}
            <p class="help-warm">
                No empty square pairs legally with square {selectedCell + 1} for the next link — tap that square again to
                cancel, or pick a different first square.
            </p>
        {:else if loopClosingSecondCells.length > 0}
            <p class="help-hot">
                <span class="help-ring" aria-hidden="true"></span>
                Green dashed lines and pulsing rings: second tap there <strong>closes a loop</strong> and triggers collapse.
            </p>
        {:else}
            <p class="help-muted">
                Dashed slate lines: second tap there is a <strong>legal link</strong> but does not close a loop yet (no collapse).
                Green highlights only appear when a second tap would close a loop.
            </p>
        {/if}
    {/if}
</div>

<style>
    .board-help {
        box-sizing: border-box;
        width: 100%;
        max-width: var(--board-size);
        padding: 0.65rem 0.8rem;
        border-radius: 8px;
        background: #0f172a;
        border: 1px solid #334155;
        font-size: 0.8rem;
        line-height: 1.45;
        color: #cbd5e1;
    }
    .board-help--in-rail {
        max-width: none;
        border: none;
        background: transparent;
        padding: 0;
    }
    .board-help p {
        margin: 0 0 0.5rem;
    }
    .board-help p:last-child {
        margin-bottom: 0;
    }
    .board-help strong {
        color: #e2e8f0;
    }
    .help-hot {
        color: #bbf7d0;
    }
    .help-warm {
        color: #fde68a;
    }
    .help-muted {
        color: #94a3b8;
    }
    .help-ring {
        display: inline-block;
        width: 0.55rem;
        height: 0.55rem;
        border-radius: 999px;
        background: #4ade80;
        margin-right: 0.35rem;
        vertical-align: middle;
        box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.45);
    }
</style>
