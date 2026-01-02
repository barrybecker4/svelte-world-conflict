<script lang="ts">
    import { IconButton } from 'shared-ui';
    import { formatCredits } from '$lib/utils/formatUtils';
    import PropertyIcon from '$lib/components/property/PropertyIcon.svelte';
    import TokenIcon from '../board/TokenIcon.svelte';
    import TrashIcon from '../board/icons/TrashIcon.svg?raw';
    import { extractSvgContent } from '$lib/utils/svgUtils';
    import type { Player } from '$lib/game/entities/gameTypes';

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

    const trashIconContent = $derived(extractSvgContent(TrashIcon));
</script>

<div
    class="hero"
    class:hero-brown={propertyColor === 'brown'}
    class:hero-light-blue={propertyColor === 'light-blue'}
    class:hero-purple={propertyColor === 'purple'}
    class:hero-orange={propertyColor === 'orange'}
    class:hero-red={propertyColor === 'red'}
    class:hero-yellow={propertyColor === 'yellow'}
    class:hero-green={propertyColor === 'green' || propertyColor === 'spaceport'}
    class:hero-blue={propertyColor === 'blue'}
    class:hero-utility={propertyColor === 'utility'}
>
    <div class="hero-left">
        {#if propertyId}
            <div class="icon-tile" title="Property">
                <PropertyIcon {propertyId} />
            </div>
        {/if}
        <div class="hero-meta">
            <div class="meta-row">
                <span class="meta-label">
                    <span class="mini-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                            <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" stroke="currentColor" stroke-width="2" />
                            <path d="M4 20a8 8 0 0 1 16 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                        </svg>
                    </span>
                    Owner
                </span>
                {#if ownerPlayer}
                    <span class="meta-value owner-pill">
                        <TokenIcon token={ownerPlayer.token} slotIndex={ownerPlayer.slotIndex} size="1em" />
                        {ownerPlayer.name}
                    </span>
                {:else}
                    <span class="meta-value muted">Unowned</span>
                {/if}
            </div>

            {#if !isUtility}
                <div class="meta-row">
                    <span class="meta-label">
                        <span class="mini-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M12 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                                <path d="M17 7H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                        </span>
                        BaseTax
                    </span>
                    <span class="meta-value">{formatCredits(baseTax)}</span>
                </div>
            {/if}

            {#if isRegularProperty}
                <div class="meta-row">
                    <span class="meta-label">
                        <span class="mini-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H10v7H4a1 1 0 0 1-1-1V10Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                            </svg>
                        </span>
                        Buildings
                    </span>
                    <div class="meta-value-with-actions">
                        {#if buildingCount.cities > 0}
                            <span class="meta-value">1 City</span>
                        {:else}
                            <span class="meta-value">{buildingCount.colonies}/4 Colonies</span>
                        {/if}
                        {#if canTakeActions && !isMortgaged}
                            <div class="action-buttons">
                                {#if buildingCount.cities === 0 && buildingCount.colonies < 4}
                                    <IconButton
                                        variant="primary"
                                        size="sm"
                                        onclick={onBuildColony}
                                        disabled={!canBuildColony}
                                        title={!canBuildColony ? 'Cannot build colony (need monopoly and credits)' : `Build Colony (${formatCredits(colonyCost)})`}
                                    >
                                        ↑
                                    </IconButton>
                                {:else if buildingCount.colonies >= 4 && buildingCount.cities === 0}
                                    <IconButton
                                        variant="primary"
                                        size="sm"
                                        onclick={onBuildCity}
                                        disabled={!canBuildCity}
                                        title={!canBuildCity ? 'Cannot build city (need credits)' : `Build City (${formatCredits(cityCost)})`}
                                    >
                                        ↑
                                    </IconButton>
                                {:else if buildingCount.cities > 0}
                                    <IconButton
                                        variant="primary"
                                        size="sm"
                                        disabled={true}
                                        title="Cannot build more buildings"
                                    >
                                        ↑
                                    </IconButton>
                                {/if}
                                <IconButton
                                    variant="default"
                                    size="sm"
                                    onclick={onSellBuilding}
                                    disabled={!canSellBuilding}
                                    title={!canSellBuilding ? 'No buildings to sell' : 'Sell one building for half price'}
                                >
                                    ↓
                                </IconButton>
                            </div>
                        {/if}
                    </div>
                </div>
            {/if}

            <div class="meta-row">
                <span class="meta-label">
                    <span class="mini-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                            <path d="M3 10h18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                            <path d="M5 10V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                            <path d="M7 10v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-8" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                        </svg>
                    </span>
                    Mortgage
                </span>
                <div class="meta-value-with-actions">
                    {#if isMortgaged}
                        <span class="meta-value danger">Mortgaged</span>
                    {:else}
                        <span class="meta-value">{formatCredits(mortgageValue)}</span>
                    {/if}
                    {#if canTakeActions}
                        <div class="action-buttons">
                            {#if isMortgaged}
                                <IconButton
                                    variant="primary"
                                    size="sm"
                                    onclick={onUnmortgage}
                                    disabled={!canUnmortgage}
                                    title={!canUnmortgage ? `Insufficient credits to unmortgage (need ${formatCredits(unmortgageCost)})` : `Unmortgage (${formatCredits(unmortgageCost)})`}
                                >
                                    $
                                </IconButton>
                            {:else}
                                <IconButton
                                    variant="default"
                                    size="sm"
                                    onclick={onMortgage}
                                    disabled={!canMortgage}
                                    title={!canMortgage ? 'Cannot mortgage property with buildings' : `Mortgage for ${formatCredits(mortgageValue)}`}
                                >
                                    $
                                </IconButton>
                                {#if canSellProperty}
                                    <IconButton
                                        variant="default"
                                        size="sm"
                                        onclick={onSellProperty}
                                        title="Sell property back to bank for original price"
                                    >
                                        <svg viewBox="20 20 60 60" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block;">
                                            {@html trashIconContent}
                                        </svg>
                                    </IconButton>
                                {/if}
                            {/if}
                        </div>
                    {/if}
                </div>
            </div>
        </div>
    </div>
</div>

<style>
    .hero {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.10);
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(59, 130, 246, 0.22), rgba(15, 23, 42, 0.0));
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

    .meta-value {
        font-size: 0.95rem;
        color: #f8fafc;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .meta-value-with-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
    }

    .action-buttons {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
        flex-shrink: 0;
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
        border: 1px solid rgba(255, 255, 255, 0.10);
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
    .hero-brown { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(139, 69, 19, 0.30), rgba(15, 23, 42, 0.0)); }
    .hero-light-blue { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(135, 206, 235, 0.28), rgba(15, 23, 42, 0.0)); }
    .hero-purple { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(147, 112, 219, 0.28), rgba(15, 23, 42, 0.0)); }
    .hero-orange { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(255, 140, 0, 0.28), rgba(15, 23, 42, 0.0)); }
    .hero-red { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(220, 20, 60, 0.26), rgba(15, 23, 42, 0.0)); }
    .hero-yellow { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(255, 215, 0, 0.22), rgba(15, 23, 42, 0.0)); }
    .hero-green { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(34, 197, 94, 0.22), rgba(15, 23, 42, 0.0)); }
    .hero-blue { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(65, 105, 225, 0.26), rgba(15, 23, 42, 0.0)); }
    .hero-utility { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(251, 191, 36, 0.22), rgba(15, 23, 42, 0.0)); }
</style>

