<script lang="ts">
    import { formatCredits } from '$lib/utils/formatUtils';
    import ColonyIcon from '../board/icons/ColonyIcon.svelte';
    import CityIcon from '../board/icons/CityIcon.svelte';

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
</script>

<div class="section">
    <div class="section-title">
        <span class="mini-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
        </span>
        TaxSchedule
    </div>

    <div class="kv">
        <div class="kv-row" class:highlighted={highlightedTaxRow === 'base'}>
            <span class="k">Base</span>
            <span class="v">{formatCredits(baseTax)}</span>
        </div>
        {#each taxWithColonies as tax, index}
            <div class="kv-row" class:highlighted={highlightedTaxRow === `colony-${index + 1}`}>
                <span class="k">{index + 1} {index + 1 === 1 ? 'Colony' : 'Colonies'}</span>
                <span class="v">{formatCredits(tax)}</span>
            </div>
        {/each}
        <div class="kv-row" class:highlighted={highlightedTaxRow === 'city'}>
            <span class="k">City</span>
            <span class="v">{formatCredits(taxWithCity)}</span>
        </div>
    </div>
</div>

<div class="section">
    <div class="section-title">
        <span class="mini-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
                <path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
            </svg>
        </span>
        UpgradeCosts
    </div>
    <div class="kv">
        <div class="kv-row">
            <span class="k">
                <ColonyIcon size="1em" />
                Colony
            </span>
            <span class="v">{formatCredits(colonyCost)}</span>
        </div>
        <div class="kv-row">
            <span class="k">
                <CityIcon size="1em" />
                City
            </span>
            <span class="v">{formatCredits(cityCost)}</span>
        </div>
    </div>
</div>

<style>
    .section {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.10);
        background: rgba(0, 0, 0, 0.16);
    }

    .section-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 0.9rem;
        color: #f8fafc;
        margin-bottom: 8px;
        letter-spacing: 0.01em;
    }

    .kv {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .kv-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        padding: 4px 0;
        border-bottom: 1px dashed rgba(255, 255, 255, 0.10);
    }
    .kv-row:last-child {
        border-bottom: none;
    }
    .kv-row.highlighted {
        background: rgba(59, 130, 246, 0.15);
        border-radius: 6px;
        padding: 6px 8px;
        margin: 0 -8px;
        border-bottom: 1px solid rgba(59, 130, 246, 0.3);
    }
    .kv-row.highlighted .k,
    .kv-row.highlighted .v {
        color: #93c5fd;
        font-weight: 700;
    }

    .k {
        color: rgba(203, 213, 225, 0.95);
        font-size: 0.9rem;
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .v {
        color: #f8fafc;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .mini-icon {
        width: 14px;
        height: 14px;
        display: inline-flex;
        color: rgba(226, 232, 240, 0.9);
    }
    .mini-icon :global(svg) {
        width: 14px;
        height: 14px;
    }
</style>

