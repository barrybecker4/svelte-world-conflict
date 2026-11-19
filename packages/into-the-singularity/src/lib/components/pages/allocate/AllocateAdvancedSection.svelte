<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import {
        loadAllocateAdvancedDisclosure,
        saveAllocateAdvancedDisclosure
    } from '#lib/client/allocateAdvancedDisclosure.js';
    import AllocateLoanSection from './AllocateLoanSection.svelte';
    import AllocateBuybackSection from './AllocateBuybackSection.svelte';
    import AllocateDividendSection from './AllocateDividendSection.svelte';

    interface Props {
        gameId: string | null | undefined;
        playerId: string | null | undefined;
        company: Company;
        macro: MacroState;
        formatCurrency: (amount: number | null | undefined) => string;
        buybackAmount: number;
        onBuybackAmountChange: (value: number) => void;
        maxBuybackAmount: number | undefined;
        buybackPreview: {
            error?: string;
            sharesRetired?: number;
            newPrice?: number;
            valid?: boolean;
        } | null;
        buybackError: string | null;
        isBuybackSubmitting: boolean;
        onExecuteBuyback: () => void;
    }

    let {
        gameId,
        playerId,
        company,
        macro,
        formatCurrency,
        buybackAmount,
        onBuybackAmountChange,
        maxBuybackAmount,
        buybackPreview,
        buybackError,
        isBuybackSubmitting,
        onExecuteBuyback
    }: Props = $props();

    let open = $state(loadAllocateAdvancedDisclosure().open);

    function toggleOpen() {
        open = !open;
        saveAllocateAdvancedDisclosure({ open });
    }
</script>

<div class="game-panel overflow-hidden">
    <div class="flex items-center justify-between gap-3 px-4 py-3">
        <div class="flex min-w-0 items-center gap-2">
            <span class="w-4 shrink-0 text-sm text-gray-500" aria-hidden="true">{open ? '▼' : '▶'}</span>
            <span class="shrink-0 font-semibold">Advanced</span>
            <span class="truncate text-xs text-gray-500">Loans · buybacks · dividends</span>
        </div>
        <button
            type="button"
            class="shrink-0 text-sm text-blue-400 hover:text-blue-300"
            onclick={toggleOpen}
            aria-expanded={open}
        >
            {open ? 'Hide' : 'Show'}
        </button>
    </div>

    {#if open}
        <div class="border-t border-gray-700/60 px-4 pb-4">
            <AllocateLoanSection {gameId} {playerId} {company} {macro} {formatCurrency} embedded />
            <AllocateBuybackSection
                {company}
                {macro}
                {formatCurrency}
                {buybackAmount}
                {onBuybackAmountChange}
                {maxBuybackAmount}
                {buybackPreview}
                {buybackError}
                {isBuybackSubmitting}
                {onExecuteBuyback}
                embedded
            />
            <AllocateDividendSection
                {company}
                {macro}
                gameId={gameId ?? undefined}
                playerId={playerId ?? null}
                {formatCurrency}
                embedded
            />
        </div>
    {/if}
</div>
