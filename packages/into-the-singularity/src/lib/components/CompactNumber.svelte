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

<span class={className} {title}>{formatCompactNumber(value)}</span>
