<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import { CurrencyAmount } from 'shared-ui';
    import type { Company, MacroState } from '#lib/game/types.js';
    import type { TradableAsset } from '#lib/game/types/events/index.js';
    import { getAssetName } from '#lib/game/market/MarketUpdater.js';
    import { getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
    import { BTC_TRADE_FEE_RATE } from '#lib/game/constants/gameConstants.js';
    import { formatBitcoinAmount } from '#lib/game/utils/currencyDisplay.js';
    import CompactNumber from '#lib/components/CompactNumber.svelte';
    import { formatCompactNumber } from '#lib/utils/compactNumberFormatting.js';
    import { logger } from 'multiplayer-framework/shared';
    import { setOnboardingProgress } from '#lib/client/feedback/onboardingProgress.js';

    const TRADABLE_ASSETS: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];

    const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
        stock_index: 'stockIndex',
        bond_index: 'bondIndex',
        gold: 'gold',
        bitcoin: 'bitcoin',
        real_estate: 'realEstate'
    };

    function getPrice(asset: TradableAsset, macro: MacroState): number {
        return macro.assetPrices[ASSET_PRICE_KEYS[asset]] ?? 0;
    }

    function getHoldings(company: Company, asset: TradableAsset): number {
        return company.portfolio[asset] ?? 0;
    }

    interface StakeOption {
        founderId: string;
        companyName: string;
        shares: number;
    }

    interface Props {
        isOpen: boolean;
        gameId: string | null;
        playerId: string | null;
        company: Company | null;
        macro: MacroState | null;
        companies?: Map<string, Company>;
        formatCurrency: (amount: number | null | undefined) => string;
        onclose: () => void;
    }

    let { isOpen, gameId, playerId, company, macro, companies, formatCurrency, onclose }: Props = $props();

    let selectedAsset = $state<TradableAsset | null>(null);
    let selectedStake = $state<StakeOption | null>(null);
    let quantityToSell = $state<number>(0);
    let error = $state<string | null>(null);
    let isSubmitting = $state(false);

    const assetsWithHoldings = $derived(
        company && macro
            ? TRADABLE_ASSETS.filter(a => {
                  if (macro.monetaryStandard === 'bitcoin' && (a === 'bitcoin' || a === 'bond_index')) return false;
                  return getHoldings(company, a) > 0;
              })
            : []
    );

    const stakesWithHoldings = $derived.by((): StakeOption[] => {
        if (!company?.portfolio?.player_companies || !companies) return [];
        const list: StakeOption[] = [];
        for (const [founderId, shares] of company.portfolio.player_companies) {
            if (shares <= 0) continue;
            const target = getCompanyByFounderId(companies, founderId) ?? companies.get(founderId);
            if (target) list.push({ founderId, companyName: target.name, shares });
        }
        return list;
    });

    const holdings = $derived(
        selectedStake ? selectedStake.shares : selectedAsset && company ? getHoldings(company, selectedAsset) : 0
    );

    const price = $derived(
        selectedStake && companies
            ? ((getCompanyByFounderId(companies, selectedStake.founderId) ?? companies.get(selectedStake.founderId))
                  ?.sharePrice ?? 0)
            : selectedAsset && macro
              ? getPrice(selectedAsset, macro)
              : 0
    );
    const btcPrice = $derived(macro?.assetPrices?.bitcoin ?? 1);
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const priceInSpendCurrency = $derived(
        isBitcoinStandard && price > 0 && btcPrice > 0 && selectedAsset !== 'bitcoin' ? price / btcPrice : price
    );

    const cashPreview = $derived.by(() => {
        if (quantityToSell <= 0 || price <= 0) return 0;
        const gross = quantityToSell * price;
        if (selectedStake) return gross;
        if (selectedAsset === 'bitcoin') {
            return gross * (1 - BTC_TRADE_FEE_RATE);
        }
        return gross;
    });

    const hasAnyHoldings = $derived(assetsWithHoldings.length > 0 || stakesWithHoldings.length > 0);

    const canSubmit = $derived(
        company &&
            macro &&
            gameId &&
            playerId &&
            (selectedAsset || selectedStake) &&
            quantityToSell > 0 &&
            quantityToSell <= holdings &&
            price > 0 &&
            !isSubmitting
    );

    function handleClose() {
        if (!isSubmitting) {
            error = null;
            selectedAsset = assetsWithHoldings[0] ?? null;
            selectedStake = null;
            quantityToSell = 0;
            onclose();
        }
    }

    $effect(() => {
        if (isOpen && company && !selectedAsset && !selectedStake) {
            if (stakesWithHoldings.length > 0) {
                selectedStake = stakesWithHoldings[0];
            } else if (assetsWithHoldings.length > 0) {
                selectedAsset = assetsWithHoldings[0];
            }
        }
        if (macro?.monetaryStandard === 'bitcoin' && selectedAsset === 'bitcoin') {
            selectedAsset = assetsWithHoldings[0] ?? null;
            if (!selectedAsset && stakesWithHoldings.length > 0) selectedStake = stakesWithHoldings[0];
        }
        if (isOpen && (selectedAsset || selectedStake)) {
            const h = selectedStake
                ? selectedStake.shares
                : selectedAsset && company
                  ? getHoldings(company, selectedAsset)
                  : 0;
            if (quantityToSell > h) quantityToSell = h;
        }
    });

    async function submit() {
        if (!canSubmit || !company || !macro || !gameId || !playerId) return;
        error = null;
        isSubmitting = true;
        try {
            const payload = selectedStake
                ? {
                      side: 'sell' as const,
                      asset: { type: 'player_company' as const, playerId: selectedStake.founderId },
                      amount: quantityToSell
                  }
                : { side: 'sell' as const, asset: selectedAsset!, amount: quantityToSell };
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'asset_trade',
                    playerId,
                    data: payload
                })
            });
            const jsonPromise = response.json();
            const data = await jsonPromise.catch(() => ({}));
            if (!response.ok) {
                error = (data as { error?: string }).error ?? 'Sell failed';
                return;
            }
            if (gameId) setOnboardingProgress(gameId, { hasDoneMarketsAction: true });
            quantityToSell = 0;
            handleClose();
        } catch (err) {
            logger.error('Sell asset error:', err);
            error = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }

    function formatQuantity(asset: TradableAsset, q: number): string {
        if (asset === 'bitcoin') return formatBitcoinAmount(q);
        return formatCompactNumber(q);
    }

    const step = $derived(selectedAsset === 'bitcoin' && holdings > 0 ? Math.max(0.0001, holdings / 1000) : 1);
</script>

<Modal {isOpen} title="Sell asset" width="480px" onclose={handleClose}>
    {#if company && macro}
        <div class="space-y-4">
            {#if hasAnyHoldings}
                <div>
                    <p class="mb-2 block text-sm text-gray-400">Asset to sell</p>
                    {#if assetsWithHoldings.length > 0}
                        <div class="mb-2 flex flex-wrap gap-2">
                            {#each assetsWithHoldings as asset}
                                {@const h = getHoldings(company, asset)}
                                <button
                                    type="button"
                                    class="rounded px-3 py-2 text-sm transition-colors {selectedAsset === asset &&
                                    !selectedStake
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                                    onclick={() => {
                                        selectedAsset = asset;
                                        selectedStake = null;
                                        quantityToSell = Math.min(quantityToSell, h);
                                        error = null;
                                    }}
                                >
                                    {getAssetName(asset)} (<CurrencyAmount
                                        value={formatQuantity(asset, h)}
                                        scaleAmount={h}
                                        scaleTooltipMode="compact"
                                    />)
                                </button>
                            {/each}
                        </div>
                    {/if}
                    {#if stakesWithHoldings.length > 0}
                        <div class="flex flex-wrap gap-2">
                            {#each stakesWithHoldings as stake}
                                <button
                                    type="button"
                                    class="rounded px-3 py-2 text-sm transition-colors {selectedStake?.founderId ===
                                    stake.founderId
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                                    onclick={() => {
                                        selectedStake = stake;
                                        selectedAsset = null;
                                        quantityToSell = Math.min(quantityToSell, stake.shares);
                                        error = null;
                                    }}
                                >
                                    {stake.companyName} (<CompactNumber value={stake.shares} /> shares)
                                </button>
                            {/each}
                        </div>
                    {/if}
                    {#if (selectedAsset || selectedStake) && price > 0}
                        <p class="mt-1 text-xs text-gray-500">
                            Price: <CurrencyAmount
                                value={formatCurrency(priceInSpendCurrency)}
                                scaleAmount={priceInSpendCurrency}
                                scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                            />
                        </p>
                    {/if}
                </div>

                {#if (selectedAsset || selectedStake) && holdings > 0}
                    <div>
                        <label for="sell-quantity" class="mb-2 flex justify-between text-sm text-gray-400">
                            <span>Quantity to sell</span>
                            <span class="text-white">
                                {#if selectedStake}
                                    <CompactNumber value={quantityToSell} /> shares
                                {:else if selectedAsset}
                                    <CurrencyAmount
                                        value={formatQuantity(selectedAsset, quantityToSell)}
                                        scaleAmount={quantityToSell}
                                        scaleTooltipMode="compact"
                                    />
                                {/if}
                            </span>
                        </label>
                        <input
                            id="sell-quantity"
                            type="range"
                            min="0"
                            max={holdings}
                            step={selectedStake ? 1 : step}
                            value={quantityToSell}
                            oninput={e => {
                                const v = parseFloat((e.currentTarget as HTMLInputElement).value);
                                quantityToSell = Number.isFinite(v) ? Math.max(0, Math.min(holdings, v)) : 0;
                                error = null;
                            }}
                            class="w-full accent-blue-500"
                        />
                        <div class="mt-1 flex justify-between text-xs text-gray-500">
                            <span>0</span>
                            <span
                                >Max: {#if selectedStake}<CompactNumber value={holdings} /> shares{:else if selectedAsset}<CurrencyAmount
                                        value={formatQuantity(selectedAsset, holdings)}
                                        scaleAmount={holdings}
                                        scaleTooltipMode="compact"
                                    />{/if}</span
                            >
                        </div>
                    </div>

                    {#if quantityToSell > 0 && price > 0}
                        <p class="text-sm text-gray-400">
                            You will receive: <CurrencyAmount
                                value={formatCurrency(cashPreview)}
                                scaleAmount={cashPreview}
                                scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                            />
                        </p>
                        {#if selectedAsset === 'bitcoin'}
                            <p class="text-xs text-gray-500">0.5% fee applies to Bitcoin trades.</p>
                        {/if}
                    {/if}
                {/if}

                {#if error}
                    <p class="text-sm text-amber-400">{error}</p>
                {/if}
            {/if}
            {#if !hasAnyHoldings}
                <p class="text-gray-400">You have no asset holdings or stakes to sell.</p>
            {/if}
        </div>
    {/if}
    {#if !company || !macro}
        <p class="text-gray-400">Loading...</p>
    {/if}

    {#snippet footer()}
        <Button variant="secondary" onclick={handleClose} disabled={isSubmitting}>Cancel</Button>
        {#if hasAnyHoldings}
            <Button variant="primary" onclick={submit} disabled={!canSubmit}>
                {isSubmitting ? 'Executing...' : 'Sell'}
            </Button>
        {/if}
    {/snippet}
</Modal>
