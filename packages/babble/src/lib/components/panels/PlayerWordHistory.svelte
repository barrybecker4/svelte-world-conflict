<script lang="ts">
    import type { MoveRecord, WordScoreBreakdown } from '#lib/game/types.js';
    import ScoreExpression from '../fx/ScoreExpression.svelte';

    interface Props {
        moves: MoveRecord[];
        playerName: string;
    }

    let { moves, playerName }: Props = $props();

    type WordRow = {
        key: string;
        word: string;
        letters: Array<{ ch: string; premium: 'DL' | 'TL' | 'DW' | 'TW' | null }>;
        breakdown: WordScoreBreakdown | null;
        score: number;
    };

    type PlayGroup = {
        at: number;
        rows: WordRow[];
        bingo: boolean;
        totalScore: number;
    };

    const groups = $derived.by((): PlayGroup[] => {
        const out: PlayGroup[] = [];
        for (const move of moves) {
            if (move.kind !== 'place') continue;
            const reveal = move.scoreReveal;
            if (reveal) {
                const rows: WordRow[] = reveal.words.map((w, i) => ({
                    key: `${move.at}-${i}-${w.word}`,
                    word: w.word,
                    letters: [...w.word].map((ch, li) => ({
                        ch,
                        premium: w.terms[li]?.premium ?? null
                    })),
                    breakdown: w,
                    score: w.score
                }));
                out.push({
                    at: move.at,
                    rows,
                    bingo: reveal.bingo,
                    totalScore: reveal.totalScore
                });
            } else if (move.words?.length) {
                out.push({
                    at: move.at,
                    rows: move.words.map((w, i) => ({
                        key: `${move.at}-${i}-${w.word}`,
                        word: w.word,
                        letters: [...w.word].map(ch => ({ ch, premium: null })),
                        breakdown: null,
                        score: w.score
                    })),
                    bingo: false,
                    totalScore: move.score ?? move.words.reduce((s, w) => s + w.score, 0)
                });
            }
        }
        // Most recent play first.
        return out.reverse();
    });
</script>

{#if groups.length === 0}
    <p class="empty">No words played yet</p>
{:else}
    <ul class="history" data-testid="player-word-history" aria-label={`Words played by ${playerName}`}>
        {#each groups as group (group.at)}
            {#each group.rows as row (row.key)}
                <li class="row">
                    <span class="letters" aria-label={row.word}>
                        {#each row.letters as L, i (i)}
                            <span
                                class="letter"
                                class:dl={L.premium === 'DL'}
                                class:tl={L.premium === 'TL'}
                                class:dw={L.premium === 'DW'}
                                class:tw={L.premium === 'TW'}
                                title={L.premium ?? undefined}
                            >
                                {L.ch}
                            </span>
                        {/each}
                    </span>
                    <span class="calc">
                        {#if row.breakdown}
                            <ScoreExpression word={row.breakdown} />
                        {:else}
                            <span class="fallback">= {row.score}</span>
                        {/if}
                    </span>
                </li>
            {/each}
            {#if group.bingo}
                <li class="bingo">+ 50 bingo</li>
            {/if}
        {/each}
    </ul>
{/if}

<style>
    .empty {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .history {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
        min-height: 0;
        overflow-y: auto;
        flex: 1 1 auto;
    }

    .row {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.25rem;
        min-width: 0;
        padding-bottom: 0.45rem;
        border-bottom: 1px solid rgba(148, 163, 184, 0.15);
    }

    .row:last-child {
        border-bottom: none;
        padding-bottom: 0;
    }

    .letters {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 2px;
    }

    .letter {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 1.15em;
        height: 1.35em;
        padding: 0 0.15em;
        border-radius: 3px;
        background: #1e293b;
        color: #f1f5f9;
        font-weight: 700;
        font-size: 0.85rem;
        line-height: 1;
        box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.25);
    }

    /* Match BabbleBoard premium cell tints under letters that used that square. */
    .letter.dl {
        background: #164e63;
        box-shadow: inset 0 -3px 0 #0e7490;
    }
    .letter.tl {
        background: #1d4ed8;
        box-shadow: inset 0 -3px 0 #2563eb;
    }
    .letter.dw {
        background: #9f1239;
        box-shadow: inset 0 -3px 0 #be123c;
    }
    .letter.tw {
        background: #b91c1c;
        box-shadow: inset 0 -3px 0 #dc2626;
    }

    .calc {
        min-width: 0;
        max-width: 100%;
        overflow-wrap: anywhere;
    }

    .fallback {
        font-family: ui-monospace, 'Cascadia Code', 'SF Mono', Menlo, monospace;
        font-size: 0.72rem;
        color: var(--game-accent-secondary, #a3e635);
        font-weight: 600;
    }

    .bingo {
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--game-accent-primary, #22d3ee);
        padding-left: 0.15rem;
    }
</style>
