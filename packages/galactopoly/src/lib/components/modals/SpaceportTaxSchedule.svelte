<script lang="ts">
    import { formatCredits } from '$lib/utils/formatUtils';
    import TaxSchedule from './TaxSchedule.svelte';
    import TaxScheduleRow from './TaxScheduleRow.svelte';
    import TaxScheduleHint from './TaxScheduleHint.svelte';

    interface Props {
        spaceportTaxSchedule: number[];
        highlightedTaxRow: string | null;
    }

    let { spaceportTaxSchedule, highlightedTaxRow }: Props = $props();

    const spaceportIcon = '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2l3 9-3 3-3-3 3-9Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /><path d="M7 14l-3 8 8-3 8 3-3-8" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>';
</script>

<TaxSchedule title="Spaceport Tax" iconSvg={spaceportIcon}>
    {#snippet children()}
        {#each spaceportTaxSchedule as tax, index}
            <TaxScheduleRow
                label="{index + 1} Spaceports"
                value={formatCredits(tax)}
                isHighlighted={highlightedTaxRow === `spaceport-${index + 1}`}
            />
        {/each}
    {/snippet}
    {#snippet hint()}
        <TaxScheduleHint>
            Tax increases with the number of spaceports owned (non-mortgaged).
        </TaxScheduleHint>
    {/snippet}
</TaxSchedule>
