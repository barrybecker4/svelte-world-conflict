<script lang="ts">
    import { IconButton } from 'shared-ui';
    import { formatCredits } from '#lib/utils/formatUtils.js';

    interface Props {
        buildingCount: { colonies: number; cities: number };
        canTakeActions: boolean;
        isMortgaged: boolean;
        canBuildColony: boolean;
        canBuildCity: boolean;
        canSellBuilding: boolean;
        colonyCost: number;
        cityCost: number;
        onBuildColony?: () => Promise<void>;
        onBuildCity?: () => Promise<void>;
        onSellBuilding?: () => Promise<void>;
    }

    let {
        buildingCount,
        canTakeActions,
        isMortgaged,
        canBuildColony,
        canBuildCity,
        canSellBuilding,
        colonyCost,
        cityCost,
        onBuildColony,
        onBuildCity,
        onSellBuilding
    }: Props = $props();
</script>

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
                    title={!canBuildColony
                        ? 'Cannot build colony (need monopoly and credits)'
                        : `Build Colony (${formatCredits(colonyCost)})`}
                >
                    ↑
                </IconButton>
            {:else if buildingCount.colonies >= 4 && buildingCount.cities === 0}
                <IconButton
                    variant="primary"
                    size="sm"
                    onclick={onBuildCity}
                    disabled={!canBuildCity}
                    title={!canBuildCity
                        ? 'Cannot build city (need credits)'
                        : `Build City (${formatCredits(cityCost)})`}
                >
                    ↑
                </IconButton>
            {:else if buildingCount.cities > 0}
                <IconButton variant="primary" size="sm" disabled={true} title="Cannot build more buildings">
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

<style>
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
</style>
