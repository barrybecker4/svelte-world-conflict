<script lang="ts">
    import type { Company, MacroState } from '$lib/game/types';
    import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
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
        /** All companies in the game (keyed by company id). Required to show the "Stakes in other companies" section. */
        companies?: Map<string, Company>;
    }

    let { company, macro, formatCurrency, showCashOrLiquidBitcoin = false, isOwnCompany = true, companies }: Props = $props();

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

{#if companies && company.portfolio?.player_companies && company.portfolio.player_companies.size > 0}
    <div class="mt-4 pt-4 border-t border-gray-700">
        <div class="text-xs text-gray-400 flex items-center mb-2">
            Stakes in other companies
            <MetricTooltip text={`Shares in other player companies owned by ${companyLabel}. Percentage is of that company's total shares. Value is based on each company's current share price and is included in net worth. This is separate from an acquisition, which merges the other company into yours.`} />
        </div>
        <div class="space-y-2">
            {#each Array.from(company.portfolio.player_companies.entries()) as [founderId, shares]}
                {@const targetCompany = getCompanyByFounderId(companies, founderId) ?? companies.get(founderId)}
                {@const outstanding = targetCompany?.sharesOutstanding ?? 0}
                {@const pct = outstanding > 0 ? (100 * shares) / outstanding : 0}
                {#if targetCompany && shares > 0}
                    <div class="flex justify-between items-baseline text-sm">
                        <span class="font-medium">{targetCompany.name}</span>
                        <span class="text-gray-400">{formatCompactNumber(shares)} shares {outstanding > 0 ? `(${pct.toFixed(1)}%)` : ''}</span>
                    </div>
                    <div class="text-xs text-gray-500 -mt-1">
                        <CurrencyAmount value={formatCurrency(isBitcoinStandard ? shares * targetCompany.sharePrice : toNumeraireForDisplay(shares * targetCompany.sharePrice, macro))} />
                    </div>
                {/if}
            {/each}
        </div>
    </div>
{/if}
