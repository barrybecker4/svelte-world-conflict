<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import { CurrencyAmount } from 'shared-ui';
    import type { Company, MacroState } from '$lib/game/types';
    import type { TradableAsset } from '$lib/game/types/events';
import { getAssetName } from '$lib/game/market/MarketUpdater';
import { BTC_TRADE_FEE_RATE } from '$lib/game/constants/gameConstants';
import { formatBitcoinAmount } from '$lib/game/utils/currencyDisplay';
    import { formatCompactNumber } from '$lib/utils/compactNumberFormatting';
    import { logger } from 'multiplayer-framework/shared';

    const TRADABLE_ASSETS: TradableAsset[] = [
        'stock_index',
        'bond_index',
        'gold',
        'bitcoin',
        'real_estate',
    ];

    const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
        stock_index: 'stockIndex',
        bond_index: 'bondIndex',
        gold: 'gold',
        bitcoin: 'bitcoin',
        real_estate: 'realEstate',
    };

    function getPrice(asset: TradableAsset, macro: MacroState): number {
        return macro.assetPrices[ASSET_PRICE_KEYS[asset]] ?? 0;
    }

    function getHoldings(company: Company, asset: TradableAsset): number {
        return company.portfolio[asset] ?? 0;
    }

    interface Props {
        isOpen: boolean;
        gameId: string | null;
        playerId: string | null;
        company: Company | null;
        macro: MacroState | null;
        formatCurrency: (amount: number | null | undefined) => string;
        onclose: () => void;
    }

    let {
        isOpen,
        gameId,
        playerId,
        company,
        macro,
        formatCurrency,
        onclose,
    }: Props = $props();

    let selectedAsset = $state<TradableAsset | null>(null);
    let quantityToSell = $state<number>(0);
    let error = $state<string | null>(null);
    let isSubmitting = $state(false);

    const assetsWithHoldings = $derived(
        company && macro
            ? TRADABLE_ASSETS.filter((a) => {
                if (macro.monetaryStandard === 'bitcoin' && (a === 'bitcoin' || a === 'bond_index')) return false;
                return getHoldings(company, a) > 0;
            })
            : [],
    );

    const holdings = $derived(
        selectedAsset && company ? getHoldings(company, selectedAsset) : 0,
    );

    const price = $derived(
        selectedAsset && macro ? getPrice(selectedAsset, macro) : 0,
    );
    const btcPrice = $derived(macro?.assetPrices?.bitcoin ?? 1);
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const priceInSpendCurrency = $derived(
        isBitcoinStandard && price > 0 && btcPrice > 0 && selectedAsset !== 'bitcoin'
            ? price / btcPrice
            : price
    );

    const cashPreview = $derived.by(() => {
        if (quantityToSell <= 0 || price <= 0) return 0;
        const gross = quantityToSell * price;
        if (selectedAsset === 'bitcoin') {
            return gross * (1 - BTC_TRADE_FEE_RATE);
        }
        return gross;
    });

    const canSubmit = $derived(
        company &&
        macro &&
        gameId &&
        playerId &&
        selectedAsset &&
        quantityToSell > 0 &&
        quantityToSell <= holdings &&
        price > 0 &&
        !isSubmitting
    );

    function handleClose() {
        if (!isSubmitting) {
            error = null;
            selectedAsset = assetsWithHoldings[0] ?? null;
            quantityToSell = 0;
            onclose();
        }
    }

    $effect(() => {
        if (isOpen && company && assetsWithHoldings.length > 0) {
            if (!selectedAsset || getHoldings(company, selectedAsset) === 0) {
                selectedAsset = assetsWithHoldings[0];
            }
        }
        if (macro?.monetaryStandard === 'bitcoin' && selectedAsset === 'bitcoin') {
            selectedAsset = assetsWithHoldings[0] ?? null;
        }
        if (isOpen && selectedAsset && company) {
            const h = getHoldings(company, selectedAsset);
            if (quantityToSell > h) quantityToSell = h;
        }
    });

    async function submit() {
        if (!canSubmit || !company || !macro || !gameId || !playerId || !selectedAsset) return;
        error = null;
        isSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'asset_trade',
                    playerId,
                    data: { side: 'sell', asset: selectedAsset, amount: quantityToSell },
                }),
            });
            const jsonPromise = response.json();
            const data = await jsonPromise.catch(() => ({}));
            if (!response.ok) {
                error = (data as { error?: string }).error ?? 'Sell failed';
                return;
            }
            quantityToSell = 0;
            handleClose();
        } catch (error) {
            logger.error('Sell asset error:', error);
            error = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }

    function formatQuantity(asset: TradableAsset, q: number): string {
        if (asset === 'bitcoin') return formatBitcoinAmount(q);
        return formatCompactNumber(q);
    }

    const step = $derived(
        selectedAsset === 'bitcoin' && holdings > 0
            ? Math.max(0.0001, holdings / 1000)
            : 1,
    );
</script>

<Modal
    isOpen={isOpen}
    title="Sell asset"
    width="480px"
    onclose={handleClose}
>
    {#if company && macro}
        <div class="space-y-4">
            {#if assetsWithHoldings.length > 0}
                <div>
                    <p class="text-sm text-gray-400 block mb-2">Asset to sell</p>
                    <div class="flex flex-wrap gap-2">
                        {#each assetsWithHoldings as asset}
                            {@const h = getHoldings(company, asset)}
                            <button
                                type="button"
                                class="px-3 py-2 rounded text-sm transition-colors {selectedAsset === asset
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                                onclick={() => {
                                    selectedAsset = asset;
                                    quantityToSell = Math.min(quantityToSell, h);
                                    error = null;
                                }}
                            >
                                {getAssetName(asset)} (<CurrencyAmount value={formatQuantity(asset, h)} />)
                            </button>
                        {/each}
                    </div>
                    {#if selectedAsset}
                        <p class="text-xs text-gray-500 mt-1">
                            Price: <CurrencyAmount value={formatCurrency(priceInSpendCurrency)} />
                        </p>
                    {/if}
                </div>

                {#if selectedAsset && holdings > 0}
                    <div>
                        <label for="sell-quantity" class="text-sm text-gray-400 flex justify-between mb-2">
                            <span>Quantity to sell</span>
                            <span class="text-white"><CurrencyAmount value={formatQuantity(selectedAsset, quantityToSell)} /></span>
                        </label>
                        <input
                            id="sell-quantity"
                            type="range"
                            min="0"
                            max={holdings}
                            step={step}
                            value={quantityToSell}
                            oninput={(e) => {
                                const v = parseFloat((e.currentTarget as HTMLInputElement).value);
                                quantityToSell = Number.isFinite(v) ? Math.max(0, Math.min(holdings, v)) : 0;
                                error = null;
                            }}
                            class="w-full accent-blue-500"
                        />
                        <div class="flex justify-between text-xs text-gray-500 mt-1">
                            <span>0</span>
                            <span>Max: <CurrencyAmount value={formatQuantity(selectedAsset, holdings)} /></span>
                        </div>
                    </div>

                    {#if quantityToSell > 0 && price > 0}
                        <p class="text-sm text-gray-400">
                            You will receive: <CurrencyAmount value={formatCurrency(cashPreview)} />
                        </p>
                        {#if selectedAsset === 'bitcoin'}
                            <p class="text-xs text-gray-500">0.5% fee applies to Bitcoin trades.</p>
                        {/if}
                    {/if}
                {/if}

                {#if error}
                    <p class="text-amber-400 text-sm">{error}</p>
                {/if}
            {/if}
            {#if assetsWithHoldings.length === 0}
                <p class="text-gray-400">You have no asset holdings to sell.</p>
            {/if}
        </div>
    {/if}
    {#if !company || !macro}
        <p class="text-gray-400">Loading...</p>
    {/if}

    {#snippet footer()}
        <Button variant="secondary" onclick={handleClose} disabled={isSubmitting}>Cancel</Button>
        {#if assetsWithHoldings.length > 0}
            <Button variant="primary" onclick={submit} disabled={!canSubmit}>
                {isSubmitting ? 'Executing...' : 'Sell'}
            </Button>
        {/if}
    {/snippet}
</Modal>
