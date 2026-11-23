<script lang="ts">
    import type { GuesserBoard, ScoringMode } from '#lib/game/types.js';
    import { isCrackedGuess } from '#lib/client/crackedRow.js';
    import {
        BADGES_GAP_REM,
        BADGE_TO_PEG_RATIO,
        PEG_GAP_REM,
        PEG_SIZE_MAX_REM,
        PEG_SIZE_REM,
        ROW_GAP_REM,
        ROW_NUM_WIDTH_REM
    } from './columnLayout.js';
    import PegRow from './PegRow.svelte';
    import ScoreBadges from './ScoreBadges.svelte';
    import { Button, Spinner } from 'shared-ui';

    interface Props {
        board: GuesserBoard;
        scoringMode: ScoringMode;
        positions?: number;
        showAutoScore?: boolean;
        autoScoreLabel?: string;
        autoScoreTitle?: string;
        onAutoScore?: () => void | Promise<void>;
        compact?: boolean;
        celebrateCrack?: boolean;
    }

    let {
        board,
        scoringMode,
        positions: positionsProp,
        showAutoScore = false,
        autoScoreLabel = 'Score',
        autoScoreTitle = '',
        onAutoScore,
        compact = false,
        celebrateCrack = false
    }: Props = $props();

    const positions = $derived(
        positionsProp ??
            board.pending?.pegs.length ??
            board.guesses[0]?.pegs.length ??
            4
    );

    const rows = $derived(
        [...board.guesses]
            .map((g, idx) => ({ g, num: idx + 1 }))
            .reverse()
    );

    /** Fixed rem chrome beside fluid pegs/badges (num, row gaps, peg gaps, badge gap). */
    const rowChromeRem = $derived(
        ROW_NUM_WIDTH_REM +
            ROW_GAP_REM +
            Math.max(0, positions - 1) * PEG_GAP_REM +
            ROW_GAP_REM +
            BADGES_GAP_REM
    );
</script>

<div
    class="stack"
    class:compact
    style={`--positions:${positions};--row-chrome:${rowChromeRem}rem;--badge-peg-ratio:${BADGE_TO_PEG_RATIO};--peg-floor:${PEG_SIZE_REM}rem;--peg-ceil:${PEG_SIZE_MAX_REM}rem;--badges-gap:${BADGES_GAP_REM}rem`}
    data-testid={`guess-stack-${board.slotIndex}`}
>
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
        <div class="guess" class:cracked data-cracked={cracked ? 'true' : undefined}>
            <span class="num">{num}</span>
            <PegRow
                pegs={g.pegs}
                pegMarks={g.pegMarks}
                scoringMode={scoringMode}
                size={compact ? 'sm' : 'md'}
                celebrate={cracked && celebrateCrack}
            />
            <div class="trailing">
                <ScoreBadges counts={g.counts} />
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
            calc(
                (100cqw - var(--row-chrome, 2.85rem)) /
                    (var(--positions, 4) + 2 * var(--badge-peg-ratio, 0.85))
            ),
            var(--peg-ceil, 12.5rem)
        );
        --peg-size-sm: 1.15rem;
    }
    .stack.compact {
        --peg-size: 1.15rem;
        --peg-size-sm: 1.15rem;
        /* Start scrolled to the trailing Score/badges when the row overflows. */
        direction: rtl;
    }
    .stack.compact .guess {
        direction: ltr;
    }
    .guess {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: nowrap;
        width: max-content;
        min-width: 100%;
    }
    .guess.pending {
        background: rgb(251 191 36 / 0.12);
        border-radius: 0.4rem;
        padding: 0.35rem;
    }
    .guess.cracked {
        background: rgb(34 197 94 / 0.22);
        border: 1px solid rgb(74 222 128 / 0.65);
        border-radius: 0.4rem;
        padding: 0.3rem 0.35rem;
        box-shadow: 0 0 0 1px rgb(34 197 94 / 0.15);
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
        min-width: calc(
            2 * (var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85)) + var(--badges-gap, 0.35rem)
        );
        width: calc(
            2 * (var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85)) + var(--badges-gap, 0.35rem)
        );
    }
    :global(.score-btn) {
        padding-left: 0.4rem !important;
        padding-right: 0.4rem !important;
        font-size: 0.7rem !important;
        white-space: nowrap;
        max-width: 100%;
    }
</style>
