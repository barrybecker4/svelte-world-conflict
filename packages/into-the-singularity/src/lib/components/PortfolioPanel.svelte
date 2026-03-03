<script lang="ts">
    import type { Company, MacroState } from '$lib/game/types';
    import { formatCompactNumber } from '$lib/utils/compactNumberFormatting';
    import { formatBitcoinAmount, formatBitcoinAmountOrThrow, toNumeraireForDisplay } from '$lib/game/utils/currencyDisplay';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';

    interface Props {
        company: Company;
        macro: MacroState;
        formatCurrency: (amount: number | null | undefined) => string;
        /** When true, show Cash (or Liquid Bitcoin under bitcoin standard) as first column. Used on both Dashboard and Markets. */
        showCashOrLiquidBitcoin?: boolean;
        /** When false, tooltips use "this company" instead of "your company". Use when viewing another player's company. */
        isOwnCompany?: boolean;
    }

    let { company, macro, formatCurrency, showCashOrLiquidBitcoin = false, isOwnCompany = true }: Props = $props();

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const companyLabel = $derived(isOwnCompany ? 'your company' : 'this company');
    const btcPrice = $derived(macro?.assetPrices?.bitcoin ?? 0);
    /** Under Bitcoin standard, cash is the only liquid BTC (portfolio.bitcoin was merged in at transition). */
    const cashOrLiquidBtc = $derived(
        isBitcoinStandard
            ? company.cash
            : btcPrice > 0
              ? company.cash / btcPrice + (company.portfolio?.bitcoin ?? 0)
              : 0
    );
</script>

<div class="grid grid-cols-2 md:grid-cols-6 gap-3">
    {#if showCashOrLiquidBitcoin}
        {#if isBitcoinStandard}
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Cash
                    <MetricTooltip text="Cash reserves in BTC. Under Bitcoin standard the unit of account is Bitcoin; there is no separate Bitcoin asset." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={formatBitcoinAmountOrThrow(cashOrLiquidBtc, macro, 'Cash')} /></div>
                <div class="text-xs text-gray-500">—</div>
            </div>
        {:else}
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Cash
                    <MetricTooltip text="Cash reserves available for operations and asset purchases." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(company.cash)} /></div>
                <div class="text-xs text-gray-500">—</div>
            </div>
        {/if}
    {/if}
    <div>
        <div class="text-xs text-gray-400 flex items-center">
            Stock Index
            <MetricTooltip text={`Number of stock index shares owned by ${companyLabel}. The value below shows the total market value of these holdings.`} />
        </div>
        <div class="text-base font-semibold">{formatCompactNumber(company.portfolio.stock_index)} shares</div>
        <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(isBitcoinStandard ? company.portfolio.stock_index * macro.assetPrices.stockIndex : toNumeraireForDisplay(company.portfolio.stock_index * macro.assetPrices.stockIndex, macro))} /></div>
    </div>
    {#if !isBitcoinStandard}
        <div>
            <div class="text-xs text-gray-400 flex items-center">
                Bond Index
                <MetricTooltip text={`Number of bond index shares owned by ${companyLabel}. The value below shows the total market value of these holdings.`} />
            </div>
            <div class="text-base font-semibold">{formatCompactNumber(company.portfolio.bond_index)} shares</div>
            <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(isBitcoinStandard ? company.portfolio.bond_index * macro.assetPrices.bondIndex : toNumeraireForDisplay(company.portfolio.bond_index * macro.assetPrices.bondIndex, macro))} /></div>
        </div>
    {/if}
    <div>
        <div class="text-xs text-gray-400 flex items-center">
            Gold
            <MetricTooltip text={`Amount of gold (in ounces) owned by ${companyLabel}. The value below shows the total market value of these holdings.`} />
        </div>
        <div class="text-base font-semibold">{formatCompactNumber(company.portfolio.gold)} oz</div>
        <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(isBitcoinStandard ? company.portfolio.gold * macro.assetPrices.gold : toNumeraireForDisplay(company.portfolio.gold * macro.assetPrices.gold, macro))} /></div>
    </div>
    {#if !isBitcoinStandard}
        <div>
            <div class="text-xs text-gray-400 flex items-center">
                Bitcoin
                <MetricTooltip text={`Amount of Bitcoin owned by ${companyLabel}. The value below shows the total market value of these holdings.`} />
            </div>
            <div class="text-base font-semibold"><CurrencyAmount value={formatBitcoinAmount(company.portfolio.bitcoin)} /></div>
            <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(toNumeraireForDisplay(company.portfolio.bitcoin * macro.assetPrices.bitcoin, macro))} /></div>
        </div>
    {/if}
    <div>
        <div class="text-xs text-gray-400 flex items-center">
            Real Estate
            <MetricTooltip text={`Number of real estate units owned by ${companyLabel}. The value below shows the total market value of these holdings.`} />
        </div>
        <div class="text-base font-semibold">{formatCompactNumber(company.portfolio.real_estate)} units</div>
        <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(isBitcoinStandard ? company.portfolio.real_estate * macro.assetPrices.realEstate : toNumeraireForDisplay(company.portfolio.real_estate * macro.assetPrices.realEstate, macro))} /></div>
    </div>
</div>
