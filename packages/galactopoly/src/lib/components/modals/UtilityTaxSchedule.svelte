<script lang="ts">
    import TaxSchedule from './TaxSchedule.svelte';
    import TaxScheduleRow from './TaxScheduleRow.svelte';
    import TaxScheduleHint from './TaxScheduleHint.svelte';

    interface Props {
        highlightedTaxRow: string | null;
    }

    let { highlightedTaxRow }: Props = $props();

    const utilityIcon = '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>';
</script>

<TaxSchedule title="Utility Tax" iconSvg={utilityIcon}>
    {#snippet children()}
        <TaxScheduleRow
            label="1 Utility"
            value="4× Dice"
            isHighlighted={highlightedTaxRow === 'utility-1'}
        />
        <TaxScheduleRow
            label="2 Utilities"
            value="10× Dice"
            isHighlighted={highlightedTaxRow === 'utility-2'}
        />
    {/snippet}
    {#snippet hint()}
        <TaxScheduleHint>
            Utility tax is based on the dice roll and owned utilities (non-mortgaged).
            For example, if you have one utility and someone lands on it after having rolled a 7, then they pay you $28.
        </TaxScheduleHint>
    {/snippet}
</TaxSchedule>
