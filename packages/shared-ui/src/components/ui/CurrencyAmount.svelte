<script lang="ts">
    interface Props {
        value: string;
        /** Native tooltip for compact scale (e.g. Million (10^6)); optional. */
        title?: string | undefined;
    }

    let { value, title = undefined }: Props = $props();

    const SAT_TOOLTIP = 'sat = Satoshi. There are 100,000,000 Satoshis in a Bitcoin';

    const parts = $derived.by(() => {
        if (!value || typeof value !== 'string') {
            return { symbol: '', number: value ?? '', isSat: false };
        }
        if (value.endsWith(' sat')) {
            return { symbol: '', number: value.slice(0, -4).trimEnd(), isSat: true };
        }
        if (value.startsWith('$')) {
            return { symbol: '$', number: value.slice(1), isSat: false };
        }
        if (value.startsWith('\u20BF')) {
            return { symbol: '\u20BF', number: value.slice(1), isSat: false };
        }
        return { symbol: '', number: value, isSat: false };
    });
</script>

{#if parts.symbol}
    <span class="currency-amount" {title}>
        <span class="currency-symbol">{parts.symbol}</span><span class="currency-number">{parts.number}</span>
    </span>
{/if}
{#if !parts.symbol && parts.isSat}
    <span class="currency-amount" {title}>
        <span class="currency-number">{parts.number}</span> <span class="currency-unit" title={SAT_TOOLTIP}>sat</span>
    </span>
{/if}
{#if !parts.symbol && !parts.isSat}
    <span class="currency-number" {title}>{parts.number}</span>
{/if}

<style>
    .currency-symbol {
        opacity: 0.65;
    }

    .currency-unit {
        opacity: 0.65;
        cursor: help;
    }
</style>
