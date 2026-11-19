<script lang="ts">
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import PropertyIcon from '#lib/components/property/PropertyIcon.svelte';
    import TokenIcon from '../board/TokenIcon.svelte';
    import PropertyMetaRow from './PropertyMetaRow.svelte';
    import BuildingActions from './BuildingActions.svelte';
    import MortgageActions from './MortgageActions.svelte';
    import { getPropertyHeroColorClass } from '#lib/utils/propertyColorUtils.js';
    import type { Player } from '#lib/game/entities/gameTypes.js';

    interface Props {
        propertyId?: number;
        propertyColor: string;
        ownerPlayer: Player | null;
        baseTax: number;
        isUtility: boolean;
        isRegularProperty: boolean;
        buildingCount: { colonies: number; cities: number };
        isMortgaged: boolean;
        canTakeActions: boolean;
        mortgageValue: number;
        unmortgageCost: number;
        canBuildColony: boolean;
        canBuildCity: boolean;
        canSellBuilding: boolean;
        canSellProperty: boolean;
        canMortgage: boolean;
        canUnmortgage: boolean;
        colonyCost: number;
        cityCost: number;
        onBuildColony?: () => Promise<void>;
        onBuildCity?: () => Promise<void>;
        onSellBuilding?: () => Promise<void>;
        onMortgage?: () => Promise<void>;
        onUnmortgage?: () => Promise<void>;
        onSellProperty?: () => Promise<void>;
    }

    let {
        propertyId,
        propertyColor,
        ownerPlayer,
        baseTax,
        isUtility,
        isRegularProperty,
        buildingCount,
        isMortgaged,
        canTakeActions,
        mortgageValue,
        unmortgageCost,
        canBuildColony,
        canBuildCity,
        canSellBuilding,
        canSellProperty,
        canMortgage,
        canUnmortgage,
        colonyCost,
        cityCost,
        onBuildColony,
        onBuildCity,
        onSellBuilding,
        onMortgage,
        onUnmortgage,
        onSellProperty
    }: Props = $props();

    const heroColorClass = $derived(getPropertyHeroColorClass(propertyColor as any));

    const ownerIcon =
        '<svg viewBox="0 0 24 24" fill="none"><path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" stroke="currentColor" stroke-width="2" /><path d="M4 20a8 8 0 0 1 16 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';
    const baseTaxIcon =
        '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /><path d="M17 7H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>';
    const buildingsIcon =
        '<svg viewBox="0 0 24 24" fill="none"><path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H10v7H4a1 1 0 0 1-1-1V10Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>';
    const mortgageIcon =
        '<svg viewBox="0 0 24 24" fill="none"><path d="M3 10h18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /><path d="M5 10V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /><path d="M7 10v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-8" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>';
</script>

<div class="hero {heroColorClass}">
    <div class="hero-left">
        {#if propertyId}
            <div class="icon-tile" title="Property">
                <PropertyIcon {propertyId} />
            </div>
        {/if}
        <div class="hero-meta">
            <PropertyMetaRow label="Owner" iconSvg={ownerIcon}>
                {#if ownerPlayer}
                    <span class="meta-value owner-pill">
                        <TokenIcon token={ownerPlayer.token} slotIndex={ownerPlayer.slotIndex} size="1em" />
                        {ownerPlayer.name}
                    </span>
                {:else}
                    <span class="meta-value muted">Unowned</span>
                {/if}
            </PropertyMetaRow>

            {#if !isUtility}
                <PropertyMetaRow label="BaseTax" iconSvg={baseTaxIcon}>
                    <span class="meta-value">{formatCredits(baseTax)}</span>
                </PropertyMetaRow>
            {/if}

            {#if isRegularProperty}
                <PropertyMetaRow label="Buildings" iconSvg={buildingsIcon}>
                    <BuildingActions
                        {buildingCount}
                        {canTakeActions}
                        {isMortgaged}
                        {canBuildColony}
                        {canBuildCity}
                        {canSellBuilding}
                        {colonyCost}
                        {cityCost}
                        {onBuildColony}
                        {onBuildCity}
                        {onSellBuilding}
                    />
                </PropertyMetaRow>
            {/if}

            <PropertyMetaRow label="Mortgage" iconSvg={mortgageIcon}>
                <MortgageActions
                    {isMortgaged}
                    {canTakeActions}
                    {canMortgage}
                    {canUnmortgage}
                    {canSellProperty}
                    {mortgageValue}
                    {unmortgageCost}
                    {onMortgage}
                    {onUnmortgage}
                    {onSellProperty}
                />
            </PropertyMetaRow>
        </div>
    </div>
</div>

<style>
    .hero {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(59, 130, 246, 0.22), rgba(15, 23, 42, 0));
    }

    .hero-left {
        display: grid;
        grid-template-columns: 72px 1fr;
        gap: 10px;
        align-items: start;
    }

    .icon-tile {
        width: 72px;
        height: 72px;
        border-radius: 14px;
        display: grid;
        place-items: center;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(0, 0, 0, 0.22);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
    }

    .hero-meta {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .meta-row {
        display: grid;
        grid-template-columns: 92px 1fr;
        gap: 8px;
        align-items: center;
        min-width: 0;
    }

    .meta-label {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        font-size: 0.78rem;
        letter-spacing: 0.02em;
        color: rgba(203, 213, 225, 0.95);
        text-transform: uppercase;
        white-space: nowrap;
    }

    .muted {
        color: rgba(148, 163, 184, 0.95);
    }

    .danger {
        color: #f87171;
        font-weight: 700;
    }

    .owner-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.1);
        max-width: 100%;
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

    /* Color accents */
    .hero-brown {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(139, 69, 19, 0.3), rgba(15, 23, 42, 0));
    }
    .hero-light-blue {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(135, 206, 235, 0.28), rgba(15, 23, 42, 0));
    }
    .hero-purple {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(147, 112, 219, 0.28), rgba(15, 23, 42, 0));
    }
    .hero-orange {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(255, 140, 0, 0.28), rgba(15, 23, 42, 0));
    }
    .hero-red {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(220, 20, 60, 0.26), rgba(15, 23, 42, 0));
    }
    .hero-yellow {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(255, 215, 0, 0.22), rgba(15, 23, 42, 0));
    }
    .hero-green {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(34, 197, 94, 0.22), rgba(15, 23, 42, 0));
    }
    .hero-blue {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(65, 105, 225, 0.26), rgba(15, 23, 42, 0));
    }
    .hero-utility {
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(251, 191, 36, 0.22), rgba(15, 23, 42, 0));
    }
</style>
