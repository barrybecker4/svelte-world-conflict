<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { currentCompany, macroState, gameState, updateGameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import BuyAssetModal from '$lib/components/modals/BuyAssetModal.svelte';
    import SellAssetModal from '$lib/components/modals/SellAssetModal.svelte';
    import { hydrateGameStateFromApi } from '$lib/composables/useMacroHistory';
    import { getPurchasingPowerTooltipSentence } from '$lib/game/company/purchasingPower';
    import MarketsPageHeader from '$lib/components/markets/MarketsPageHeader.svelte';
    import MarketsPortfolioSection from '$lib/components/markets/MarketsPortfolioSection.svelte';
    import MarketsChartsPanel from '$lib/components/markets/MarketsChartsPanel.svelte';
    import MarketsTamByIndustryPanel from '$lib/components/markets/MarketsTamByIndustryPanel.svelte';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let gameStateData = $derived($gameState);
    let mode = $derived($currencyMode);

    const tamByIndustryTooltip = $derived.by(() => {
        const base =
            "Current total addressable market size per industry. TAM grows with GDP over time and is modified by technology unlocks and events. Under fiat or transitional monetary systems, TAM also grows with inflation. Financial services TAM shrinks as bitcoin adoption increases (down to about 10% at full bitcoin standard). Company revenue is a share of their industry's TAM.";
        if (!macro) return base;
        return `${base} ${getPurchasingPowerTooltipSentence(macro)}`;
    });

    const gameId = $derived($page.params?.gameId ?? null);
    const playerId = $derived.by(() => {
        if (typeof window === 'undefined' || !gameId) return null;
        try {
            return loadGameCreator(gameId)?.playerId ?? null;
        } catch {
            return null;
        }
    });

    let showBuyModal = $state(false);
    let showSellModal = $state(false);

    const formatCurrency = $derived((amount: number | null | undefined) =>
        formatCurrencyUtil(amount, macro, mode)
    );

    onMount(() => {
        if (!gameId || typeof fetch === 'undefined' || (typeof document !== 'undefined' && document.hidden))
            return;
        hydrateGameStateFromApi(gameId, updateGameState);
    });
</script>

{#if company && macro}
    <div class="space-y-4">
        <MarketsPageHeader
            {macro}
            inflationVolatilityMultiplier={gameStateData?.config.inflationVolatilityMultiplier}
        />

        <MarketsPortfolioSection
            {company}
            {macro}
            companies={gameStateData?.companies}
            formatCurrency={formatCurrency}
            onBuy={() => (showBuyModal = true)}
            onSell={() => (showSellModal = true)}
        />

        <MarketsChartsPanel {gameId} {macro} gameState={gameStateData ?? undefined} {formatCurrency} />

        <MarketsTamByIndustryPanel {macro} {mode} tooltipText={tamByIndustryTooltip} />

        <BuyAssetModal
            isOpen={showBuyModal}
            {gameId}
            {playerId}
            {company}
            {macro}
            companies={gameStateData?.companies ?? new Map()}
            {formatCurrency}
            onclose={() => (showBuyModal = false)}
        />
        <SellAssetModal
            isOpen={showSellModal}
            {gameId}
            {playerId}
            {company}
            {macro}
            companies={gameStateData?.companies}
            {formatCurrency}
            onclose={() => (showSellModal = false)}
        />
    </div>
{:else}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading market data...</div>
    </div>
{/if}
