<script lang="ts">
    import PortfolioPanel from '$lib/components/PortfolioPanel.svelte';
    import type { Company, GameState, MacroState } from '$lib/game/types';

    interface Props {
        company: Company;
        macro: MacroState;
        companies: GameState['companies'] | undefined;
        formatCurrency: (amount: number | null | undefined) => string;
        onBuy: () => void;
        onSell: () => void;
    }

    let { company, macro, companies, formatCurrency, onBuy, onSell }: Props = $props();

    const canTrade = $derived(company.status === 'active');
</script>

<div class="game-panel p-4">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h3 class="text-lg font-semibold">Portfolio</h3>
        <div class="flex gap-2">
            <button
                class="px-4 py-2 rounded bg-green-700 text-white text-sm font-medium hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!canTrade}
                onclick={onBuy}
            >
                Buy
            </button>
            <button
                class="px-4 py-2 rounded bg-amber-700 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!canTrade}
                onclick={onSell}
            >
                Sell
            </button>
        </div>
    </div>
    <PortfolioPanel
        {company}
        {macro}
        {formatCurrency}
        showCashOrLiquidBitcoin={true}
        showAllocationPie={true}
        {companies}
    />
</div>
