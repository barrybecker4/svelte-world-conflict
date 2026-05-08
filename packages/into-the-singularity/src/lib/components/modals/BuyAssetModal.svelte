<script lang="ts">
    import { Modal, Button, CashAmountSlider, CurrencyAmount, MetricTooltip } from 'shared-ui';
    import type { Company, MacroState } from '$lib/game/types';
    import type { TradableAsset } from '$lib/game/types/events';
    import { getAssetName } from '$lib/game/market/MarketUpdater';
    import { applyBtcScarcityPricing, getBtcEffectiveBasePriceForBuy, getBtcSupplyInfo } from '$lib/game/market/bitcoin';
    import { BTC_TRADE_FEE_RATE } from '$lib/game/constants/gameConstants';
    import { formatBitcoinAmount } from '$lib/game/utils/currencyDisplay';
    import CompactNumber from '$lib/components/CompactNumber.svelte';
    import { logger } from 'multiplayer-framework/shared';
    import { setOnboardingProgress } from '$lib/client/feedback/onboardingProgress';

    const ALL_TRADABLE_ASSETS: TradableAsset[] = [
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

    interface Props {
        isOpen: boolean;
        gameId: string | null;
        playerId: string | null;
        company: Company | null;
        macro: MacroState | null;
        companies: Map<string, Company>;
        formatCurrency: (amount: number | null | undefined) => string;
        onclose: () => void;
    }

    let {
        isOpen,
        gameId,
        playerId,
        company,
        macro,
        companies,
        formatCurrency,
        onclose,
    }: Props = $props();

    const tradableAssets = $derived(
        macro?.monetaryStandard === 'bitcoin'
            ? (ALL_TRADABLE_ASSETS.filter((a) => a !== 'bitcoin' && a !== 'bond_index') as TradableAsset[])
            : ALL_TRADABLE_ASSETS
    );

    let selectedAsset = $state<TradableAsset>('stock_index');

    $effect(() => {
        if (macro?.monetaryStandard === 'bitcoin' && (selectedAsset === 'bitcoin' || selectedAsset === 'bond_index')) {
            selectedAsset = 'stock_index';
        }
    });
    let cashAmount = $state<number>(0);
    let error = $state<string | null>(null);
    let isSubmitting = $state(false);
    let receivedQuantity = $state<number | null>(null);
    let recurringBuy = $state(false);

    const price = $derived(macro ? getPrice(selectedAsset, macro) : 0);
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const btcPrice = $derived(macro?.assetPrices?.bitcoin ?? 1);
    const priceInSpendCurrency = $derived(
        isBitcoinStandard && price > 0 && btcPrice > 0 && selectedAsset !== 'bitcoin'
            ? price / btcPrice
            : price
    );
    const cashAfterFee = $derived(
        selectedAsset === 'bitcoin' && cashAmount > 0 ? cashAmount * (1 - BTC_TRADE_FEE_RATE) : cashAmount
    );
    const btcPreview = $derived.by(() => {
        if (selectedAsset !== 'bitcoin' || !macro || cashAmount <= 0) return null;
        const basePrice = price;
        if (basePrice <= 0) return null;
        const spendForBtc = cashAfterFee;
        const effectiveBasePrice = getBtcEffectiveBasePriceForBuy(basePrice, spendForBtc, macro, companies);
        const scarcity = applyBtcScarcityPricing(effectiveBasePrice, spendForBtc, macro, companies);
        let qty = scarcity.quantity;
        qty = Math.min(qty, Math.floor(spendForBtc / scarcity.price));
        if (qty < 1 && spendForBtc > 0) {
            qty = 1;
        }
        const effectivePrice = qty >= 1 && qty * scarcity.price > spendForBtc ? spendForBtc / qty : scarcity.price;
        return { quantity: qty, effectivePrice };
    });
    const quantityPreview = $derived(
        priceInSpendCurrency > 0 && cashAmount > 0
            ? selectedAsset === 'bitcoin' && btcPreview
                ? btcPreview.quantity
                : cashAmount / priceInSpendCurrency
            : 0
    );
    const naiveQuantity = $derived(
        price > 0 && cashAmount > 0
            ? selectedAsset === 'bitcoin'
                ? cashAfterFee / price
                : cashAmount / price
            : 0
    );
    const btcUtilization = $derived.by(() => {
        if (selectedAsset !== 'bitcoin' || !macro) return 0;
        const { totalHeld, scarcityDenom } = getBtcSupplyInfo(macro, companies);
        return scarcityDenom > 0 ? totalHeld / scarcityDenom : 0;
    });
    const isPartialFill = $derived(
        selectedAsset === 'bitcoin' &&
            btcUtilization >= 0.4 &&
            btcPreview &&
            btcPreview.quantity > 0 &&
            btcPreview.quantity < naiveQuantity
    );
    const canSubmit = $derived(
        company &&
        macro &&
        gameId &&
        playerId &&
        cashAmount > 0 &&
        cashAmount <= company.cash &&
        price > 0 &&
        !isSubmitting
    );

    const cashFormatter = $derived(
        isBitcoinStandard
            ? (amount: number | null | undefined) => formatBitcoinAmount(amount ?? 0)
            : formatCurrency
    );

    const activeRecurringList = $derived(
        company && !company.isAI && company.recurringAssetBuys?.length
            ? company.recurringAssetBuys
            : []
    );

    function handleClose() {
        if (!isSubmitting) {
            error = null;
            cashAmount = 0;
            receivedQuantity = null;
            recurringBuy = false;
            onclose();
        }
    }

    async function cancelAllRecurring() {
        if (!gameId || !playerId || isSubmitting) return;
        error = null;
        isSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'recurring_asset_buy_cancel',
                    playerId,
                    data: {},
                }),
            });
            const data = (await response.json().catch(() => ({}))) as { error?: string };
            if (!response.ok) {
                error = data.error ?? 'Cancel failed';
                return;
            }
        } catch (e) {
            logger.error('Cancel recurring buy error:', e);
            error = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }

    async function cancelRecurringForAsset(asset: TradableAsset) {
        if (!gameId || !playerId || isSubmitting) return;
        error = null;
        isSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'recurring_asset_buy_cancel',
                    playerId,
                    data: { asset },
                }),
            });
            const data = (await response.json().catch(() => ({}))) as { error?: string };
            if (!response.ok) {
                error = data.error ?? 'Cancel failed';
                return;
            }
        } catch (e) {
            logger.error('Cancel recurring buy error:', e);
            error = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }

    async function submit() {
        if (!canSubmit || !company || !macro || !gameId || !playerId) return;
        error = null;
        isSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'asset_trade',
                    playerId,
                    data: {
                        side: 'buy',
                        asset: selectedAsset,
                        amount: cashAmount,
                        ...(recurringBuy ? { recurring: true } : {}),
                    },
                }),
            });
            const jsonPromise = response.json();
            const data = (await jsonPromise.catch(() => ({}))) as {
                error?: string;
                assetTrade?: { quantity?: number; executedPrice?: number };
            };
            if (!response.ok) {
                error = data.error ?? 'Buy failed';
                return;
            }
            setOnboardingProgress(gameId, { hasDoneMarketsAction: true });
            cashAmount = 0;
            if (selectedAsset === 'bitcoin' && data.assetTrade?.quantity != null) {
                receivedQuantity = data.assetTrade.quantity;
            } else {
                handleClose();
            }
        } catch (error) {
            logger.error('Buy asset error:', error);
            error = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }
</script>

<Modal
    isOpen={isOpen}
    title="Buy asset"
    width="480px"
    onclose={handleClose}
>
    {#if company && macro}
        <div class="space-y-4">
            <p class="text-sm text-gray-400">
                Spend cash at current market price. Available: <CurrencyAmount
                    value={cashFormatter(company.cash)}
                    scaleAmount={company.cash}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </p>

            {#if activeRecurringList.length > 0}
                <div class="rounded-md border border-gray-600 bg-gray-800/50 p-3 text-sm space-y-2">
                    <p class="text-xs text-gray-500">
                        One summary per simulated year covers all auto-buys below. Each line runs weekly; skipped if cash is below that line&apos;s full amount.
                    </p>
                    <ul class="space-y-2">
                        {#each activeRecurringList as row (row.asset)}
                            <li class="flex flex-wrap items-center justify-between gap-2 text-gray-300">
                                <span>
                                    <CurrencyAmount
                                        value={cashFormatter(row.amount)}
                                        scaleAmount={row.amount}
                                        scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                                    /> / week — {getAssetName(row.asset)}
                                </span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isSubmitting}
                                    onclick={() => cancelRecurringForAsset(row.asset)}
                                >
                                    Remove
                                </Button>
                            </li>
                        {/each}
                    </ul>
                    <Button
                        variant="secondary"
                        customClass="mt-1"
                        disabled={isSubmitting}
                        onclick={cancelAllRecurring}
                    >
                        Cancel all auto-buys
                    </Button>
                </div>
            {/if}

            <div>
                <p class="text-sm text-gray-400 block mb-2">Asset</p>
                <div class="flex flex-wrap gap-2">
                    {#each tradableAssets as asset}
                        <button
                            type="button"
                            class="px-3 py-2 rounded text-sm transition-colors {selectedAsset === asset
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => { selectedAsset = asset; error = null; }}
                        >
                            {getAssetName(asset)}
                        </button>
                    {/each}
                </div>
                <p class="text-xs text-gray-500 mt-1">
                    Price: <CurrencyAmount
                        value={formatCurrency(priceInSpendCurrency)}
                        scaleAmount={priceInSpendCurrency}
                        scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                    />
                </p>
            </div>

            <div>
                <CashAmountSlider
                    id="buy-asset-amount"
                    label="Amount to spend"
                    cashBalance={company.cash}
                    value={cashAmount}
                    onValueChange={(v) => { cashAmount = v; error = null; }}
                    formatCurrency={cashFormatter}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>

            {#if cashAmount > 0 && price > 0}
                <p class="text-sm text-gray-400">
                    {#if selectedAsset === 'bitcoin' && isPartialFill && btcPreview}
                        Due to limited supply, your order will only be partially filled. You will get
                        <CurrencyAmount
                            value={formatBitcoinAmount(btcPreview.quantity)}
                            scaleAmount={btcPreview.quantity}
                            scaleTooltipMode="compact"
                        />
                        for
                        <CurrencyAmount
                            value={formatCurrency(btcPreview.effectivePrice * btcPreview.quantity)}
                            scaleAmount={btcPreview.effectivePrice * btcPreview.quantity}
                            scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                        />
                        (<CurrencyAmount
                            value={formatCurrency(btcPreview.effectivePrice)}
                            scaleAmount={btcPreview.effectivePrice}
                            scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                        /> per ฿)
                    {:else}
                        You will receive: {#if selectedAsset === 'bitcoin'}
                            <CurrencyAmount
                                value={formatBitcoinAmount(quantityPreview)}
                                scaleAmount={quantityPreview}
                                scaleTooltipMode="compact"
                            />
                        {:else}
                            <CompactNumber value={quantityPreview} /> {selectedAsset === 'gold' ? 'oz' : selectedAsset === 'real_estate' ? 'units' : 'shares'}
                        {/if}
                    {/if}
                </p>
                {#if selectedAsset === 'bitcoin' && cashAmount > 0}
                    <p class="text-xs text-gray-500">0.5% fee applies to Bitcoin trades. Actual amount may be less when supply is limited or other players trade.</p>
                {/if}
            {/if}

            {#if !company.isAI}
                <div class="flex items-center gap-2 text-sm text-gray-300">
                    <label class="flex cursor-pointer items-center gap-2">
                        <input
                            type="checkbox"
                            class="shrink-0 rounded border-gray-600"
                            bind:checked={recurringBuy}
                            disabled={isSubmitting}
                        />
                        <span>Recurring buy (weekly)</span>
                    </label>
                    <MetricTooltip
                        placement="bottom"
                        text={`Add or update this amount for ${getAssetName(selectedAsset)} each in-game week. You can schedule multiple assets. One combined summary per simulated year.`}
                    />
                </div>
            {/if}

            {#if receivedQuantity != null && selectedAsset === 'bitcoin'}
                <p class="text-sm text-green-400">
                    You received
                    <CurrencyAmount
                        value={formatBitcoinAmount(receivedQuantity)}
                        scaleAmount={receivedQuantity}
                        scaleTooltipMode="compact"
                    />.
                </p>
            {/if}
            {#if error}
                <p class="text-amber-400 text-sm">{error}</p>
            {/if}
        </div>
    {:else}
        <p class="text-gray-400">Loading...</p>
    {/if}

    {#snippet footer()}
        <Button variant="secondary" onclick={handleClose} disabled={isSubmitting}>Cancel</Button>
        <Button variant="primary" onclick={submit} disabled={!canSubmit}>
            {isSubmitting ? 'Executing...' : 'Buy'}
        </Button>
    {/snippet}
</Modal>
