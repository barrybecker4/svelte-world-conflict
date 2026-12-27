<script lang="ts">
    import type { Snippet } from 'svelte';
    import { isWouldYouRatherPrompt, WOULD_YOU_RATHER_HINT } from '#lib/core/promptFormat.js';
    import type { ResolvedTurnSnapshot } from '#lib/game/cardMotion.js';
    import { replyLabel, verdictLabel } from '#lib/game/replyLabel.js';
    import type { ActiveTurn, VerdictVote } from '#lib/game/types.js';

    interface Props {
        prompt: string;
        /** The answer and whether it matched. Null until the Answering player has answered. */
        resolved: ResolvedTurnSnapshot | null;
        active: ActiveTurn | null;
        judgeVerdict: VerdictVote | null;
        judgeReason: string | null;
        mySlot: number;
        nameOf: (slot: number) => string;
        /** True when the local player acts on this Dilemma, using the controls in `children`. */
        highlighted: boolean;
        children: Snippet;
    }

    let { prompt, resolved, active, judgeVerdict, judgeReason, mySlot, nameOf, highlighted, children }: Props =
        $props();

    const statements = $derived(
        [
            { slot: active?.challengerSlot, verb: 'challenged', text: active?.challengeReason },
            { slot: active?.answeringSlot, verb: 'defended', text: active?.defense },
            { slot: active?.challengerSlot, verb: 'replied', text: active?.rebuttal }
        ].filter(s => s.text)
    );

    function who(slot: number | null | undefined): string {
        return slot === mySlot ? 'You' : nameOf(slot ?? -1);
    }
</script>

<section class={{ highlighted }} data-testid={highlighted ? 'action-panel' : 'dilemma-card'}>
    <p class="prompt">{prompt}</p>
    {#if isWouldYouRatherPrompt(prompt)}
        <p class="format-hint" data-testid="would-you-rather-hint">{WOULD_YOU_RATHER_HINT}</p>
    {/if}

    {#if resolved}
        <div class="outcome">
            <p>
                {who(resolved.answeringSlot)} answered <strong>{replyLabel(resolved.answer)}</strong>
                {#if resolved.dependsReason}
                    <q>{resolved.dependsReason}</q>
                {/if}
            </p>
            <p>
                {who(resolved.askingSlot)} wanted <strong>{replyLabel(resolved.replyWas)}</strong>
                {#if resolved.matched}
                    <span class="mark match" data-testid="match-check" aria-hidden="true">✓</span>
                {:else}
                    <span class="mark miss" data-testid="miss-x" aria-hidden="true">✗</span>
                {/if}
            </p>
        </div>
    {/if}

    {#each statements as statement (statement.verb)}
        <p class="statement">
            <span class="speaker">{who(statement.slot)} {statement.verb}</span>
            {statement.text}
        </p>
    {/each}

    {#if judgeVerdict}
        <p class="statement" data-testid="judge-verdict">
            <span class="speaker">The judge ruled {verdictLabel(judgeVerdict)}</span>
            {judgeReason}
        </p>
    {/if}

    {@render children()}
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 0.9rem;
        padding: 1.1rem 1.2rem 1.2rem;
        background: #18181b;
        border: 2px solid #3f3f46;
        border-radius: 14px;
        overflow-wrap: anywhere;
    }
    .highlighted {
        border-color: var(--game-accent-soft, #fbbf24);
        background: color-mix(in srgb, var(--game-accent, #f59e0b) 14%, #18181b);
    }
    p {
        margin: 0;
    }
    .prompt {
        font-size: 1.1rem;
        line-height: 1.5;
        color: #fafafa;
    }
    .format-hint {
        font-size: 0.9rem;
        color: #d4d4d8;
    }
    .outcome {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        font-size: 1.05rem;
        line-height: 1.45;
        color: #d4d4d8;
    }
    strong {
        color: var(--game-accent-soft, #fbbf24);
    }
    .statement {
        padding-left: 0.85rem;
        border-left: 3px solid #71717a;
        font-size: 1.05rem;
        line-height: 1.45;
        color: #f4f4f5;
    }
    .speaker {
        display: block;
        font-size: 0.9rem;
        font-weight: 600;
        color: #d4d4d8;
    }
    .mark {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.35rem;
        height: 1.35rem;
        margin-left: 0.25rem;
        border-radius: 999px;
        font-size: 0.95rem;
        font-weight: 800;
        animation: mark-pop 0.35s ease-out;
    }
    .mark.match {
        background: #34d399;
        color: #052e16;
    }
    .mark.miss {
        background: #f87171;
        color: #450a0a;
    }
    @keyframes mark-pop {
        from {
            transform: scale(0.4);
            opacity: 0;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .mark {
            animation: none;
        }
    }
</style>
