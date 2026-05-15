<script lang="ts">
    import {
        getCurrencyScaleTooltip,
        type CurrencyScaleTooltipMode
    } from '../../utils/currencyScaleTooltip';

    interface Props {
        value: string;
        /** Native tooltip; when set, overrides scale-based title from `scaleAmount`. */
        title?: string | undefined;
        /** Raw numeric amount for suffix tooltips (Qa = quadrillion, etc.) when `title` is not set. */
        scaleAmount?: number | null | undefined;
        /** Use `usdFiat` for $…K/M/B/Qa from formatUSD; `compact` for M+ from formatCompactNumber / BTC-scale cash. */
        scaleTooltipMode?: CurrencyScaleTooltipMode;
    }

    let {
        value,
        title = undefined,
        scaleAmount = undefined,
        scaleTooltipMode = 'usdFiat'
    }: Props = $props();

    const resolvedTitle = $derived(
        title ??
            (scaleAmount != null && Number.isFinite(scaleAmount)
                ? getCurrencyScaleTooltip(scaleAmount, scaleTooltipMode) ?? undefined
                : undefined)
    );

    const SAT_TOOLTIP = 'sat = Satoshi. There are 100,000,000 Satoshis in a Bitcoin';

    function splitCurrencyParts(v: string): { symbol: string; number: string; isSat: boolean } {
        if (!v || typeof v !== 'string') {
            return { symbol: '', number: v ?? '', isSat: false };
        }
        if (v.endsWith(' sat')) {
            return { symbol: '', number: v.slice(0, -4).trimEnd(), isSat: true };
        }
        if (v.startsWith('$')) {
            return { symbol: '$', number: v.slice(1), isSat: false };
        }
        if (v.startsWith('\u20BF')) {
            return { symbol: '\u20BF', number: v.slice(1), isSat: false };
        }
        return { symbol: '', number: v, isSat: false };
    }

    const parts = $derived(splitCurrencyParts(value));
</script>

{#if parts.symbol}
    <span class="currency-amount" title={resolvedTitle}>
        <span class="currency-symbol">{parts.symbol}</span><span class="currency-number">{parts.number}</span>
    </span>
{/if}
{#if !parts.symbol && parts.isSat}
    <span class="currency-amount" title={resolvedTitle}>
        <span class="currency-number">{parts.number}</span> <span class="currency-unit" title={SAT_TOOLTIP}>sat</span>
    </span>
{/if}
{#if !parts.symbol && !parts.isSat}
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
