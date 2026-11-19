<script lang="ts">
    import { MetricTooltip } from 'shared-ui';
    import { segmentGlossaryText } from '#lib/game/segmentGlossaryText.js';

    interface Props {
        text: string;
    }

    let { text }: Props = $props();

    const segments = $derived(segmentGlossaryText(text));
</script>

{#each segments as segment, i (i)}
    {#if segment.kind === 'text'}
        {segment.text}
    {:else}
        <MetricTooltip text={segment.definition} placement="bottom">
            <span class="glossary-term">{segment.text}</span>
        </MetricTooltip>
    {/if}
{/each}

<style>
    :global(.glossary-term) {
        cursor: help;
        text-decoration: underline dotted #71717a;
        text-underline-offset: 0.15em;
    }
</style>
