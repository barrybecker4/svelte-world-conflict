<script lang="ts">
    interface Props {
        value: string;
    }

    let { value }: Props = $props();

    const parts = $derived.by(() => {
        if (!value || typeof value !== 'string') {
            return { symbol: '', number: value ?? '' };
        }
        if (value.startsWith('$')) {
            return { symbol: '$', number: value.slice(1) };
        }
        if (value.startsWith('\u20BF')) {
            return { symbol: '\u20BF', number: value.slice(1) };
        }
        return { symbol: '', number: value };
    });
</script>

{#if parts.symbol}
    <span class="currency-amount">
        <span class="currency-symbol">{parts.symbol}</span><span class="currency-number">{parts.number}</span>
    </span>
{:else}
    <span class="currency-number">{parts.number}</span>
{/if}

<style>
    .currency-symbol {
        opacity: 0.65;
    }
</style>
