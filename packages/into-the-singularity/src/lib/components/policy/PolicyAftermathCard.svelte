<script lang="ts">
    import type { PolicyResolvedAftermathCardFields } from '#lib/game/policy/policyAftermath.js';

    let {
        aftermath,
        variant = 'events'
    }: {
        aftermath: PolicyResolvedAftermathCardFields;
        variant?: 'events' | 'recap';
    } = $props();

    const outerClass = $derived(
        variant === 'events'
            ? 'rounded border border-cyan-500/30 bg-cyan-950/20 p-2 mt-0.5 mb-1 space-y-1.5 text-xs'
            : 'mt-1.5 rounded border border-cyan-500/30 bg-cyan-950/20 p-2 space-y-1.5 text-xs'
    );

    const consequenceClass = $derived(
        variant === 'events' ? 'text-gray-200 leading-snug' : 'text-gray-300 leading-snug'
    );
</script>

<div class={outerClass}>
    {#if aftermath.consequence}
        <p class={consequenceClass}>{aftermath.consequence}</p>
    {/if}
    {#if aftermath.hints.length}
        <ul class="list-inside list-disc space-y-0.5 leading-snug text-gray-400">
            {#each aftermath.hints as hint (hint)}
                <li>{hint}</li>
            {/each}
        </ul>
    {/if}
    {#if aftermath.industryLine}
        <p class="leading-snug text-gray-400">{aftermath.industryLine}</p>
    {/if}
    {#if aftermath.multiplierEffects.length}
        <ul class="list-inside list-disc space-y-0.5 leading-snug text-cyan-300/90">
            {#each aftermath.multiplierEffects as line (line)}
                <li>{line}</li>
            {/each}
        </ul>
    {/if}
</div>
