<script lang="ts">
    import { IconButton } from 'shared-ui';
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import TrashIcon from '../board/icons/TrashIcon.svg?raw';
    import { extractSvgContent } from '#lib/utils/svgUtils.js';

    interface Props {
        isMortgaged: boolean;
        canTakeActions: boolean;
        canMortgage: boolean;
        canUnmortgage: boolean;
        canSellProperty: boolean;
        mortgageValue: number;
        unmortgageCost: number;
        onMortgage?: () => Promise<void>;
        onUnmortgage?: () => Promise<void>;
        onSellProperty?: () => Promise<void>;
    }

    let {
        isMortgaged,
        canTakeActions,
        canMortgage,
        canUnmortgage,
        canSellProperty,
        mortgageValue,
        unmortgageCost,
        onMortgage,
        onUnmortgage,
        onSellProperty
    }: Props = $props();

    const trashIconContent = $derived(extractSvgContent(TrashIcon));
</script>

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
                    title={!canUnmortgage
                        ? `Insufficient credits to unmortgage (need ${formatCredits(unmortgageCost)})`
                        : `Unmortgage (${formatCredits(unmortgageCost)})`}
                >
                    $
                </IconButton>
            {:else}
                <IconButton
                    variant="default"
                    size="sm"
                    onclick={onMortgage}
                    disabled={!canMortgage}
                    title={!canMortgage
                        ? 'Cannot mortgage property with buildings'
                        : `Mortgage for ${formatCredits(mortgageValue)}`}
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
                        <svg
                            viewBox="20 20 60 60"
                            width="1em"
                            height="1em"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            style="display: block;"
                        >
                            {@html trashIconContent}
                        </svg>
                    </IconButton>
                {/if}
            {/if}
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

    .meta-value.danger {
        color: #f87171;
        font-weight: 700;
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
