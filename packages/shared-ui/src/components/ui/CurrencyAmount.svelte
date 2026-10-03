<script lang="ts">
    import { getCurrencyScaleTooltip, type CurrencyScaleTooltipMode } from '../../utils/currencyScaleTooltip';
    import { getSatoshiUnitTooltip, splitTrailingSatUnit } from '../../utils/satoshiUnitTooltip';

    interface Props {
        value: string;
        /** Native tooltip; when set, overrides scale-based title from `scaleAmount`. */
        title?: string | undefined;
        /** Raw numeric amount for suffix tooltips (Qa = quadrillion, etc.) when `title` is not set. */
        scaleAmount?: number | null | undefined;
        /** Use `usdFiat` for $…K/M/B/Qa from formatUSD; `compact` for M+ from formatCompactNumber / BTC-scale cash. */
        scaleTooltipMode?: CurrencyScaleTooltipMode;
    }

    let { value, title = undefined, scaleAmount = undefined, scaleTooltipMode = 'usdFiat' }: Props = $props();

    const resolvedTitle = $derived(
        title ??
            (scaleAmount != null && Number.isFinite(scaleAmount)
                ? (getCurrencyScaleTooltip(scaleAmount, scaleTooltipMode) ?? undefined)
                : undefined)
    );

    function splitCurrencyParts(v: string): { symbol: string; number: string; unit: string } {
        if (!v || typeof v !== 'string') {
            return { symbol: '', number: v ?? '', unit: '' };
        }
        const sat = splitTrailingSatUnit(v);
        if (sat) {
            return { symbol: '', number: sat.number, unit: sat.unit };
        }
        if (v.startsWith('$')) {
            return { symbol: '$', number: v.slice(1), unit: '' };
        }
        if (v.startsWith('\u20BF')) {
            return { symbol: '\u20BF', number: v.slice(1), unit: '' };
        }
        return { symbol: '', number: v, unit: '' };
    }

    const parts = $derived(splitCurrencyParts(value));
    const unitTooltip = $derived(parts.unit ? getSatoshiUnitTooltip(parts.unit) : undefined);
</script>

{#if parts.symbol}
    <span class="currency-amount" title={resolvedTitle}>
        <span class="currency-symbol">{parts.symbol}</span><span class="currency-number">{parts.number}</span>
    </span>
{/if}
{#if !parts.symbol && parts.unit}
    <span class="currency-amount" title={resolvedTitle}>
        <span class="currency-number">{parts.number}</span>{' '}
        <span class="currency-unit" title={unitTooltip}>{parts.unit}</span>
    </span>
{/if}
{#if !parts.symbol && !parts.unit}
    <span class="currency-number" title={resolvedTitle}>{parts.number}</span>
{/if}

<style>
    .currency-amount[title] {
        cursor: help;
    }

    .currency-symbol {
        opacity: 0.65;
    }

    .currency-unit {
        opacity: 0.65;
        cursor: help;
    }
</style>
