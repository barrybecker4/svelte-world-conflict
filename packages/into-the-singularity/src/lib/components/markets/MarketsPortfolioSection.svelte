<script lang="ts">
    import PortfolioPanel from '#lib/components/PortfolioPanel.svelte';
    import type { Company, GameState, MacroState } from '#lib/game/types.js';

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
    <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-lg font-semibold">Portfolio</h3>
        <div class="flex gap-2">
            <button
                class="rounded bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!canTrade}
                onclick={onBuy}
            >
                Buy
            </button>
            <button
                class="rounded bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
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
