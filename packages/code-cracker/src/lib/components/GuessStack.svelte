<script lang="ts">
    import type { GuesserBoard, ScoringMode } from '#lib/game/types.js';
    import PegRow from './PegRow.svelte';
    import ScoreBadges from './ScoreBadges.svelte';
    import { Button } from 'shared-ui';

    interface Props {
        board: GuesserBoard;
        scoringMode: ScoringMode;
        showAutoScore?: boolean;
        autoScoreLabel?: string;
        onAutoScore?: () => void | Promise<void>;
        compact?: boolean;
    }

    let {
        board,
        scoringMode,
        showAutoScore = false,
        autoScoreLabel = 'Auto-score',
        onAutoScore,
        compact = false
    }: Props = $props();

    const rows = $derived(
        [...board.guesses]
            .map((g, idx) => ({ g, num: idx + 1 }))
            .reverse()
    );
</script>

<div class="stack" class:compact data-testid={`guess-stack-${board.slotIndex}`}>
    {#if board.pending}
        <div class="guess pending" data-testid="pending-guess">
            <span class="num">{board.guesses.length + 1}</span>
            <PegRow pegs={board.pending.pegs} size={compact ? 'sm' : 'md'} />
            {#if showAutoScore}
                <Button variant="primary" onclick={() => onAutoScore?.()} data-testid="auto-score">
                    {autoScoreLabel}
                </Button>
            {/if}
        </div>
    {/if}
    {#each rows as { g, num } (num)}
        <div class="guess">
            <span class="num">{num}</span>
            <PegRow
                pegs={g.pegs}
                pegMarks={g.pegMarks}
                scoringMode={scoringMode}
                size={compact ? 'sm' : 'md'}
            />
            {#if scoringMode === 'traditional' || !compact}
                <ScoreBadges counts={g.counts} />
            {:else}
                <ScoreBadges counts={g.counts} />
            {/if}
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
        padding: 0.5rem;
        background: #e8dcc4;
    }
    .guess {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .guess.pending {
        background: rgb(251 191 36 / 0.12);
        border-radius: 0.4rem;
        padding: 0.35rem;
    }
    .num {
        width: 1.5rem;
        font-size: 0.75rem;
        color: #5c4a32;
        text-align: right;
    }
</style>
