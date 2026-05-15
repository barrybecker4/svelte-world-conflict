<script lang="ts">
    import { formatCompactNumber, getCompactNumberTooltip } from '$lib/utils/compactNumberFormatting';

    let {
        value,
        class: className = ''
    }: {
        value: number | null | undefined;
        class?: string;
    } = $props();

    const title = $derived(getCompactNumberTooltip(value) ?? undefined);
</script>

<span class="compact-number {className}" class:has-scale-tooltip={!!title} {title}
    >{formatCompactNumber(value)}</span
>

<style>
    .compact-number.has-scale-tooltip {
        cursor: help;
    }
</style>
