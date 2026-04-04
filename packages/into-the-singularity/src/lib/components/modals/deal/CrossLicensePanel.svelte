<script lang="ts">
    import { CashAmountSlider } from 'shared-ui';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';

    interface Props {
        companyName: string;
        directionLabel: string;
        licensables: string[];
        selectedIds: string[];
        getName: (id: string) => string;
        onToggle: (id: string, checked: boolean) => void;
        feeLabel: string;
        feeValue: number;
        cashBalance: number;
        formatCurrency: (amount: number | null | undefined) => string;
        onFeeChange: (value: number) => void;
        suggestedValue?: number;
        scaleTooltipMode?: CurrencyScaleTooltipMode;
    }

    let {
        companyName,
        directionLabel,
        licensables,
        selectedIds,
        getName,
        onToggle,
        feeLabel,
        feeValue,
        cashBalance,
        formatCurrency,
        onFeeChange,
        suggestedValue,
        scaleTooltipMode = 'usdFiat'
    }: Props = $props();

    function handleChange(id: string, event: Event) {
        const checked = (event.target as HTMLInputElement).checked;
        onToggle(id, checked);
    }
</script>

<div class="cross-license-panel">
    <div class="panel-header">
        <span class="company-name">{companyName}</span>
        <span class="direction-label">{directionLabel}</span>
    </div>

    <div class="panel-section">
        <h4>Patents and milestones</h4>
        {#if licensables.length === 0}
            <p class="empty">No licensable patents or milestones</p>
        {:else}
            <div class="licensable-list">
                {#each licensables as id}
                    {@const isSelected = selectedIds.includes(id)}
                    <label class="licensable-item" class:selected={isSelected}>
                        <input
                            type="checkbox"
                            checked={isSelected}
                            onchange={(event) => handleChange(id, event)}
                        />
                        <span>{getName(id)}</span>
                    </label>
                {/each}
            </div>
        {/if}
        {#if suggestedValue != null && selectedIds.length > 0}
            <p class="suggested-value">Suggested total: {formatCurrency(suggestedValue)}</p>
        {/if}
    </div>

    <div class="panel-section">
        <CashAmountSlider
            id={`cross-license-fee-${companyName.toLowerCase().replaceAll(/\s+/g, '-')}`}
            label={feeLabel}
            cashBalance={cashBalance}
            value={feeValue}
            onValueChange={onFeeChange}
            {formatCurrency}
            {scaleTooltipMode}
        />
    </div>
</div>

<style>
    .cross-license-panel {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        background: rgba(15, 23, 42, 0.55);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.75rem;
    }

    .panel-header {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding-bottom: 0.75rem;
        border-bottom: 1px solid rgba(148, 163, 184, 0.15);
    }

    .company-name {
        color: #f8fafc;
        font-size: 1rem;
        font-weight: 600;
    }

    .direction-label {
        color: #94a3b8;
        font-size: 0.875rem;
    }

    .panel-section {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .panel-section h4 {
        margin: 0;
        color: #cbd5e1;
        font-size: 0.875rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }

    .licensable-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        max-height: 18rem;
        overflow-y: auto;
        padding-right: 0.25rem;
    }

    .licensable-item {
        display: flex;
        align-items: center;
        gap: 0.625rem;
        padding: 0.5rem 0.625rem;
        border-radius: 0.5rem;
        border: 1px solid rgba(148, 163, 184, 0.15);
        background: rgba(15, 23, 42, 0.45);
        color: #e2e8f0;
        cursor: pointer;
        transition: border-color 0.2s, background 0.2s;
    }

    .licensable-item:hover {
        border-color: rgba(148, 163, 184, 0.3);
        background: rgba(15, 23, 42, 0.65);
    }

    .licensable-item.selected {
        border-color: rgba(59, 130, 246, 0.55);
        background: rgba(37, 99, 235, 0.18);
    }

    .licensable-item input[type="checkbox"] {
        cursor: pointer;
    }

    .empty {
        margin: 0;
        color: #94a3b8;
        font-size: 0.9rem;
        font-style: italic;
    }

    .suggested-value {
        margin: 0;
        color: #94a3b8;
        font-size: 0.75rem;
    }
</style>
