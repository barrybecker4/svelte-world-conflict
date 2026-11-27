<script lang="ts">
    import type { GuesserBoard, ScoringMode } from '#lib/game/types.js';
    import type { ConsistencyRowResult } from '#lib/game/consistencyCheck.js';
    import { isCrackedGuess } from '#lib/client/crackedRow.js';
    import {
        BADGES_GAP_REM,
        BADGE_TO_PEG_RATIO,
        PEG_SIZE_MAX_REM,
        PEG_SIZE_REM,
        rowChromeRem as computeRowChromeRem
    } from './columnLayout.js';
    import {
        guessesRemaining,
        numberedGuessRows,
        resolvePositions,
        usedGuessSlots
    } from './guessStackModel.js';
    import PegRow from './PegRow.svelte';
    import ScoreBadges from './ScoreBadges.svelte';
    import { Button, Spinner } from 'shared-ui';

    interface Props {
        board: GuesserBoard;
        scoringMode: ScoringMode;
        positions?: number;
        maxGuesses?: number | null;
        showAutoScore?: boolean;
        autoScoreLabel?: string;
        autoScoreTitle?: string;
        onAutoScore?: () => void | Promise<void>;
        compact?: boolean;
        celebrateCrack?: boolean;
        /** Per scored guess (oldest-first index); null when not validating. */
        consistencyRows?: ConsistencyRowResult[] | null;
    }

    let {
        board,
        scoringMode,
        positions: positionsProp,
        maxGuesses = null,
        showAutoScore = false,
        autoScoreLabel = 'Score',
        autoScoreTitle = '',
        onAutoScore,
        compact = false,
        celebrateCrack = false,
        consistencyRows = null
    }: Props = $props();

    const positions = $derived(resolvePositions(positionsProp, board));
    const rows = $derived(numberedGuessRows(board.guesses));
    const used = $derived(usedGuessSlots(board));
    const left = $derived(maxGuesses === null ? null : guessesRemaining(maxGuesses, used));
    const showingConsistency = $derived(consistencyRows !== null && consistencyRows.length > 0);
    const rowChromeRem = $derived(
        computeRowChromeRem(positions) + (showingConsistency ? 2.75 : 0)
    );
</script>

<div
    class="stack"
    class:compact
    style={`--positions:${positions};--row-chrome:${rowChromeRem}rem;--badge-peg-ratio:${BADGE_TO_PEG_RATIO};--peg-floor:${PEG_SIZE_REM}rem;--peg-ceil:${PEG_SIZE_MAX_REM}rem;--badges-gap:${BADGES_GAP_REM}rem`}
    data-testid={`guess-stack-${board.slotIndex}`}
>
    <div class="stack-head">
        {#if !compact}
            <span class="legend" data-testid="score-legend">
                <span class="key black" aria-hidden="true"></span>right color &amp; spot
                <span class="key white" aria-hidden="true"></span>right color, wrong spot
            </span>
        {/if}
        {#if maxGuesses !== null && left !== null}
            <span
                class="remaining"
                class:low={left <= 2}
                title={`${used} of ${maxGuesses} guesses used`}
                aria-label={`${used} of ${maxGuesses} guesses used`}
                data-testid="guesses-left"
            >
                {#if compact}{used}/{maxGuesses} used{:else}{left} of {maxGuesses} guesses left{/if}
            </span>
        {/if}
    </div>
    {#if board.pending}
        <div class="guess pending" data-testid="pending-guess">
            <span class="num">{board.guesses.length + 1}</span>
            <PegRow pegs={board.pending.pegs} size={compact ? 'sm' : 'md'} />
            <div class="trailing" aria-busy="true" aria-label="Waiting for score">
                {#if showAutoScore}
                    <Button
                        variant="primary"
                        size="sm"
                        title={autoScoreTitle}
                        customClass="score-btn"
                        onclick={() => onAutoScore?.()}
                        data-testid="auto-score"
                    >
                        {autoScoreLabel}
                    </Button>
                {:else}
                    <Spinner size="sm" className="score-wait-spinner" />
                {/if}
            </div>
        </div>
    {/if}
    {#each rows as { g, num } (num)}
        {@const cracked = isCrackedGuess(g.counts, positions)}
        {@const consistency = consistencyRows?.[num - 1] ?? null}
        <div
            class="guess"
            class:cracked
            class:consistency-ok={consistency?.ok === true}
            class:consistency-bad={consistency !== null && consistency.ok === false}
            data-cracked={cracked ? 'true' : undefined}
            data-testid={consistency ? `consistency-row-${num}` : undefined}
        >
            <span class="num">{num}</span>
            <PegRow
                pegs={g.pegs}
                pegMarks={g.pegMarks}
                {scoringMode}
                size={compact ? 'sm' : 'md'}
                celebrate={cracked && celebrateCrack}
            />
            <div class="trailing" class:with-consistency={consistency !== null}>
                <ScoreBadges counts={g.counts} />
                {#if consistency}
                    <span
                        class="consistency-mark"
                        class:ok={consistency.ok}
                        class:bad={!consistency.ok}
                        aria-label={consistency.ok
                            ? 'Consistent with this clue'
                            : 'Conflicts with this clue'}
                        data-testid={`consistency-mark-${num}`}
                    >
                        {consistency.ok ? '✓' : '✗'}
                    </span>
                    {#if !consistency.ok}
                        <div class="would-be" title="Score if this draft were the Secret">
                            <ScoreBadges counts={consistency.wouldBe} />
                        </div>
                    {/if}
                {/if}
            </div>
        </div>
    {/each}
</div>

<style>
    .stack {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        overflow: auto;
        flex: 1;
        min-height: 0;
        min-width: 0;
        padding: 0.5rem;
        background: #e8dcc4;
        container-type: inline-size;
        /* Fill column: peg*positions + badge*2 + chrome = 100cqw, capped */
        --peg-size: clamp(
            var(--peg-floor, 1.75rem),
            calc((100cqw - var(--row-chrome, 2.85rem)) / (var(--positions, 4) + 2 * var(--badge-peg-ratio, 0.85))),
            var(--peg-ceil, 6.25rem)
        );
        --peg-size-sm: 1.15rem;
    }
    .stack.compact {
        --peg-size: 1.15rem;
        --peg-size-sm: 1.15rem;
        /* Start scrolled to the trailing Score/badges when the row overflows. */
        direction: rtl;
    }
    .stack.compact .guess,
    .stack.compact .stack-head {
        direction: ltr;
    }
    .stack-head {
        position: sticky;
        top: -0.5rem;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.25rem 0.75rem;
        margin: -0.5rem -0.5rem 0;
        padding: 0.35rem 0.5rem;
        background: #ddd0b4;
        color: #5c4a32;
        font-size: 0.72rem;
        font-weight: 600;
    }
    .legend {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.3rem;
    }
    .key {
        width: 0.75rem;
        height: 0.75rem;
        border-radius: 0.15rem;
        flex-shrink: 0;
    }
    .key.white {
        margin-left: 0.4rem;
        background: #f8fafc;
        border: 1px solid #94a3b8;
    }
    .key.black {
        background: #0a0a0a;
    }
    .remaining {
        margin-left: auto;
        white-space: nowrap;
    }
    .remaining.low {
        color: #b91c1c;
    }
    .guess {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: nowrap;
        box-sizing: border-box;
        width: max-content;
        min-width: 100%;
        padding: 0.3rem 0.35rem;
        border: 1px solid transparent;
        border-radius: 0.4rem;
    }
    .guess.pending {
        background: rgb(251 191 36 / 0.12);
    }
    .guess.cracked {
        background: rgb(34 197 94 / 0.22);
        border-color: rgb(74 222 128 / 0.65);
        box-shadow: 0 0 0 1px rgb(34 197 94 / 0.15);
    }
    .guess.consistency-ok:not(.cracked) {
        background: rgb(34 197 94 / 0.1);
    }
    .guess.consistency-bad {
        background: rgb(239 68 68 / 0.12);
        border-color: rgb(248 113 113 / 0.45);
    }
    .num {
        width: 1.5rem;
        flex-shrink: 0;
        font-size: 0.75rem;
        color: #5c4a32;
        text-align: right;
    }
    .trailing {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        gap: 0.35rem;
        min-width: calc(2 * (var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85)) + var(--badges-gap, 0.35rem));
        width: calc(2 * (var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85)) + var(--badges-gap, 0.35rem));
    }
    .trailing.with-consistency {
        width: auto;
        min-width: calc(
            2 * (var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85)) + var(--badges-gap, 0.35rem) + 1.5rem
        );
    }
    .consistency-mark {
        flex-shrink: 0;
        font-size: max(0.85rem, calc(var(--peg-size, 1.75rem) * 0.45));
        font-weight: 700;
        line-height: 1;
    }
    .consistency-mark.ok {
        color: #15803d;
    }
    .consistency-mark.bad {
        color: #b91c1c;
    }
    .would-be {
        opacity: 0.85;
        outline: 1px dashed rgb(185 28 28 / 0.55);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }
    :global(.score-btn) {
        padding-left: 0.4rem !important;
        padding-right: 0.4rem !important;
        font-size: 0.7rem !important;
        white-space: nowrap;
        max-width: 100%;
    }
</style>
