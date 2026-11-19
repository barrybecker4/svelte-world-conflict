<script lang="ts">
    import type { WordScoreBreakdown } from '#lib/game/types.js';

    interface Props {
        word: WordScoreBreakdown;
        compact?: boolean;
    }

    let { word, compact = false }: Props = $props();
</script>

<span class="expr" class:compact data-testid="score-expression">
    {#each word.wordMuls as wm, mi (mi)}
        <span class="word-mul {wm.premium.toLowerCase()}">{wm.mul}&nbsp;×</span>
    {/each}
    {#if word.wordMuls.length > 0}
        <span class="paren">(</span>
    {/if}
    {#each word.terms as term, ti (ti)}
        {#if ti > 0}<span class="op">+</span>{/if}
        {#if term.letterMul > 1}
            <span class="letter-mul {term.premium === 'DL' || term.premium === 'TL' ? term.premium.toLowerCase() : ''}">
                ({term.letterMul}&nbsp;×&nbsp;{term.value})
            </span>
        {:else}
            <span class="term">{term.value}</span>
        {/if}
    {/each}
    {#if word.wordMuls.length > 0}
        <span class="paren">)</span>
    {/if}
    <span class="word-eq">= {word.score}</span>
</span>

<style>
    .expr {
        display: inline;
        font-family: ui-monospace, 'Cascadia Code', 'SF Mono', Menlo, monospace;
        font-weight: 600;
        font-size: 0.78rem;
        color: #cbd5e1;
        white-space: normal;
        overflow-wrap: anywhere;
    }

    .expr.compact {
        font-size: 0.72rem;
    }

    .op {
        margin: 0 0.15em;
        opacity: 0.7;
    }

    .paren {
        opacity: 0.85;
    }

    .term {
        color: #e2e8f0;
    }

    .word-eq {
        margin-left: 0.4em;
        color: var(--game-accent-secondary, #a3e635);
    }

    .letter-mul,
    .word-mul {
        display: inline-block;
        padding: 0.05em 0.22em;
        border-radius: 0.25em;
        margin: 0 0.04em;
    }

    .dl {
        background: #164e63cc;
        color: #a5f3fc;
    }
    .tl {
        background: #1d4ed8cc;
        color: #bfdbfe;
    }
    .dw {
        background: #9f1239cc;
        color: #fecdd3;
    }
    .tw {
        background: #b91c1ccc;
        color: #fecaca;
    }
</style>
