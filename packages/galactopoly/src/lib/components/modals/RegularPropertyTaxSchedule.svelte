<script lang="ts">
    import { formatCredits } from '$lib/utils/formatUtils';
    import ColonyIcon from '../board/icons/ColonyIcon.svelte';
    import CityIcon from '../board/icons/CityIcon.svelte';
    import TaxSchedule from './TaxSchedule.svelte';
    import TaxScheduleRow from './TaxScheduleRow.svelte';

    interface Props {
        baseTax: number;
        taxWithColonies: number[];
        taxWithCity: number;
        colonyCost: number;
        cityCost: number;
        highlightedTaxRow: string | null;
    }

    let {
        baseTax,
        taxWithColonies,
        taxWithCity,
        colonyCost,
        cityCost,
        highlightedTaxRow
    }: Props = $props();

    const taxScheduleIcon = '<svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';
    const upgradeCostsIcon = '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>';
</script>

<TaxSchedule title="Tax Schedule" iconSvg={taxScheduleIcon}>
    {#snippet children()}
        <TaxScheduleRow
            label="Base"
            value={formatCredits(baseTax)}
            isHighlighted={highlightedTaxRow === 'base'}
        />
        {#each taxWithColonies as tax, index}
            <TaxScheduleRow
                label="{index + 1} {index + 1 === 1 ? 'Colony' : 'Colonies'}"
                value={formatCredits(tax)}
                isHighlighted={highlightedTaxRow === `colony-${index + 1}`}
            />
        {/each}
        <TaxScheduleRow
            label="City"
            value={formatCredits(taxWithCity)}
            isHighlighted={highlightedTaxRow === 'city'}
        />
    {/snippet}
</TaxSchedule>

<TaxSchedule title="Upgrade Costs" iconSvg={upgradeCostsIcon}>
    {#snippet children()}
        <TaxScheduleRow value={formatCredits(colonyCost)}>
            {#snippet label()}
                <ColonyIcon size="1em" />
                Colony
            {/snippet}
        </TaxScheduleRow>
        <TaxScheduleRow value={formatCredits(cityCost)}>
            {#snippet label()}
                <CityIcon size="1em" />
                City
            {/snippet}
        </TaxScheduleRow>
    {/snippet}
</TaxSchedule>
