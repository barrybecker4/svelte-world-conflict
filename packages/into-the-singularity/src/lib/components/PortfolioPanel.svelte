<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import { getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
    import CompactNumber from '#lib/components/CompactNumber.svelte';
    import {
        formatBitcoinAmount,
        formatBitcoinAmountOrThrow,
        toNumeraireForDisplay
    } from '#lib/game/utils/currencyDisplay.js';
    import { MetricTooltip, CurrencyAmount, ComparisonValueTooltip, PieChart } from 'shared-ui';
    import { buildPortfolioPieChartData } from '#lib/game/company/portfolioPieChartData.js';
    import {
        sortCompaniesForComparison,
        comparisonRowsPortfolioCash,
        comparisonRowsPortfolioStockIndex,
        comparisonRowsPortfolioBondIndex,
        comparisonRowsPortfolioGold,
        comparisonRowsPortfolioBitcoin,
        comparisonRowsPortfolioRealEstate,
        comparisonRowsStakesInTarget
    } from '#lib/client/companyComparisonRows.js';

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
        /** When set with length > 1, value cells show cross-company comparison on hover. */
        allCompanies?: Company[];
        viewerFounderId?: string | null;
        /** When true (Markets page), show allocation pie below the asset grid. */
        showAllocationPie?: boolean;
    }

    let {
        company,
        macro,
        formatCurrency,
        showCashOrLiquidBitcoin = false,
        isOwnCompany = true,
        companies,
        allCompanies = undefined,
        viewerFounderId = null,
        showAllocationPie = false
    }: Props = $props();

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

    const showComparison = $derived((allCompanies?.length ?? 0) > 1);
    const sorted = $derived(sortCompaniesForComparison(allCompanies ?? [], viewerFounderId ?? null));

    const portfolioTriggerClass =
        'cursor-help border-b border-dotted border-gray-500 border-opacity-60 block w-fit max-w-full';

    const portfolioPieData = $derived(
        showAllocationPie
            ? buildPortfolioPieChartData(company, macro, {
                  companies,
                  includeCash: showCashOrLiquidBitcoin
              })
            : { labels: [], data: [], colors: [], total: 0 }
    );
</script>

<div class="grid grid-cols-2 gap-3 md:grid-cols-6">
    {#if showCashOrLiquidBitcoin}
        {#if isBitcoinStandard}
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Cash
                    <MetricTooltip
                        text="Cash reserves in BTC. Under Bitcoin standard the unit of account is Bitcoin; there is no separate Bitcoin asset."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Cash"
                        rows={comparisonRowsPortfolioCash(sorted, viewerFounderId, macro, formatCurrency)}
                        triggerClass={portfolioTriggerClass}
                    >
                        <div>
                            <div class="text-base font-semibold">
                                <CurrencyAmount
                                    value={formatBitcoinAmountOrThrow(cashOrLiquidBtc, macro, 'Cash')}
                                    scaleAmount={cashOrLiquidBtc}
                                    scaleTooltipMode="compact"
                                />
                            </div>
                            <div class="text-xs text-gray-500">—</div>
                        </div>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={formatBitcoinAmountOrThrow(cashOrLiquidBtc, macro, 'Cash')}
                            scaleAmount={cashOrLiquidBtc}
                            scaleTooltipMode="compact"
                        />
                    </div>
                    <div class="text-xs text-gray-500">—</div>
                {/if}
            </div>
        {:else}
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Cash
                    <MetricTooltip text="Cash reserves available for operations and asset purchases." />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Cash"
                        rows={comparisonRowsPortfolioCash(sorted, viewerFounderId, macro, formatCurrency)}
                        triggerClass={portfolioTriggerClass}
                    >
                        <div>
                            <div class="text-base font-semibold">
                                <CurrencyAmount value={formatCurrency(company.cash)} scaleAmount={company.cash} />
                            </div>
                            <div class="text-xs text-gray-500">—</div>
                        </div>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount value={formatCurrency(company.cash)} scaleAmount={company.cash} />
                    </div>
                    <div class="text-xs text-gray-500">—</div>
                {/if}
            </div>
        {/if}
    {/if}
    <div>
        <div class="flex items-center text-xs text-gray-400">
            Stock Index
            <MetricTooltip
                text={`Number of stock index shares owned by ${companyLabel}. The value below shows the total market value of these holdings.`}
            />
        </div>
        {#if showComparison}
            <ComparisonValueTooltip
                title="Stock index"
                rows={comparisonRowsPortfolioStockIndex(sorted, viewerFounderId, macro, formatCurrency)}
                triggerClass={portfolioTriggerClass}
            >
                {@const idxMv = isBitcoinStandard
                    ? company.portfolio.stock_index * macro.assetPrices.stockIndex
                    : toNumeraireForDisplay(company.portfolio.stock_index * macro.assetPrices.stockIndex, macro)}
                <div>
                    <div class="text-base font-semibold">
                        <CompactNumber value={company.portfolio.stock_index} /> shares
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount
                            value={formatCurrency(idxMv)}
                            scaleAmount={idxMv}
                            scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                        />
                    </div>
                </div>
            </ComparisonValueTooltip>
        {:else}
            {@const idxMv = isBitcoinStandard
                ? company.portfolio.stock_index * macro.assetPrices.stockIndex
                : toNumeraireForDisplay(company.portfolio.stock_index * macro.assetPrices.stockIndex, macro)}
            <div class="text-base font-semibold"><CompactNumber value={company.portfolio.stock_index} /> shares</div>
            <div class="text-xs text-gray-500">
                <CurrencyAmount
                    value={formatCurrency(idxMv)}
                    scaleAmount={idxMv}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        {/if}
    </div>
    {#if !isBitcoinStandard}
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Bond Index
                <MetricTooltip
                    text={`Number of bond index shares owned by ${companyLabel}. The value below shows the total market value of these holdings.`}
                />
            </div>
            {#if showComparison}
                <ComparisonValueTooltip
                    title="Bond index"
                    rows={comparisonRowsPortfolioBondIndex(sorted, viewerFounderId, macro, formatCurrency)}
                    triggerClass={portfolioTriggerClass}
                >
                    {@const bondMv = toNumeraireForDisplay(
                        company.portfolio.bond_index * macro.assetPrices.bondIndex,
                        macro
                    )}
                    <div>
                        <div class="text-base font-semibold">
                            <CompactNumber value={company.portfolio.bond_index} /> shares
                        </div>
                        <div class="text-xs text-gray-500">
                            <CurrencyAmount value={formatCurrency(bondMv)} scaleAmount={bondMv} />
                        </div>
                    </div>
                </ComparisonValueTooltip>
            {:else}
                {@const bondMv = toNumeraireForDisplay(
                    company.portfolio.bond_index * macro.assetPrices.bondIndex,
                    macro
                )}
                <div class="text-base font-semibold"><CompactNumber value={company.portfolio.bond_index} /> shares</div>
                <div class="text-xs text-gray-500">
                    <CurrencyAmount value={formatCurrency(bondMv)} scaleAmount={bondMv} />
                </div>
            {/if}
        </div>
    {/if}
    <div>
        <div class="flex items-center text-xs text-gray-400">
            Gold
            <MetricTooltip
                text={`Amount of gold (in ounces) owned by ${companyLabel}. The value below shows the total market value of these holdings.`}
            />
        </div>
        {#if showComparison}
            <ComparisonValueTooltip
                title="Gold"
                rows={comparisonRowsPortfolioGold(sorted, viewerFounderId, macro, formatCurrency)}
                triggerClass={portfolioTriggerClass}
            >
                {@const goldMv = isBitcoinStandard
                    ? company.portfolio.gold * macro.assetPrices.gold
                    : toNumeraireForDisplay(company.portfolio.gold * macro.assetPrices.gold, macro)}
                <div>
                    <div class="text-base font-semibold"><CompactNumber value={company.portfolio.gold} /> oz</div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount
                            value={formatCurrency(goldMv)}
                            scaleAmount={goldMv}
                            scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                        />
                    </div>
                </div>
            </ComparisonValueTooltip>
        {:else}
            {@const goldMv = isBitcoinStandard
                ? company.portfolio.gold * macro.assetPrices.gold
                : toNumeraireForDisplay(company.portfolio.gold * macro.assetPrices.gold, macro)}
            <div class="text-base font-semibold"><CompactNumber value={company.portfolio.gold} /> oz</div>
            <div class="text-xs text-gray-500">
                <CurrencyAmount
                    value={formatCurrency(goldMv)}
                    scaleAmount={goldMv}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        {/if}
    </div>
    {#if !isBitcoinStandard}
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Bitcoin
                <MetricTooltip
                    text={`Amount of Bitcoin owned by ${companyLabel}. The value below shows the total market value of these holdings.`}
                />
            </div>
            {#if showComparison}
                <ComparisonValueTooltip
                    title="Bitcoin"
                    rows={comparisonRowsPortfolioBitcoin(sorted, viewerFounderId, macro, formatCurrency)}
                    triggerClass={portfolioTriggerClass}
                >
                    {@const btcUsdMv = toNumeraireForDisplay(
                        company.portfolio.bitcoin * macro.assetPrices.bitcoin,
                        macro
                    )}
                    <div>
                        <div class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatBitcoinAmount(company.portfolio.bitcoin)}
                                scaleAmount={company.portfolio.bitcoin}
                                scaleTooltipMode="compact"
                            />
                        </div>
                        <div class="text-xs text-gray-500">
                            <CurrencyAmount value={formatCurrency(btcUsdMv)} scaleAmount={btcUsdMv} />
                        </div>
                    </div>
                </ComparisonValueTooltip>
            {:else}
                {@const btcUsdMv = toNumeraireForDisplay(company.portfolio.bitcoin * macro.assetPrices.bitcoin, macro)}
                <div class="text-base font-semibold">
                    <CurrencyAmount
                        value={formatBitcoinAmount(company.portfolio.bitcoin)}
                        scaleAmount={company.portfolio.bitcoin}
                        scaleTooltipMode="compact"
                    />
                </div>
                <div class="text-xs text-gray-500">
                    <CurrencyAmount value={formatCurrency(btcUsdMv)} scaleAmount={btcUsdMv} />
                </div>
            {/if}
        </div>
    {/if}
    <div>
        <div class="flex items-center text-xs text-gray-400">
            Real Estate
            <MetricTooltip
                text={`Number of real estate units owned by ${companyLabel}. The value below shows the total market value of these holdings.`}
            />
        </div>
        {#if showComparison}
            <ComparisonValueTooltip
                title="Real estate"
                rows={comparisonRowsPortfolioRealEstate(sorted, viewerFounderId, macro, formatCurrency)}
                triggerClass={portfolioTriggerClass}
            >
                {@const reMv = isBitcoinStandard
                    ? company.portfolio.real_estate * macro.assetPrices.realEstate
                    : toNumeraireForDisplay(company.portfolio.real_estate * macro.assetPrices.realEstate, macro)}
                <div>
                    <div class="text-base font-semibold">
                        <CompactNumber value={company.portfolio.real_estate} /> units
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount
                            value={formatCurrency(reMv)}
                            scaleAmount={reMv}
                            scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                        />
                    </div>
                </div>
            </ComparisonValueTooltip>
        {:else}
            {@const reMv = isBitcoinStandard
                ? company.portfolio.real_estate * macro.assetPrices.realEstate
                : toNumeraireForDisplay(company.portfolio.real_estate * macro.assetPrices.realEstate, macro)}
            <div class="text-base font-semibold"><CompactNumber value={company.portfolio.real_estate} /> units</div>
            <div class="text-xs text-gray-500">
                <CurrencyAmount
                    value={formatCurrency(reMv)}
                    scaleAmount={reMv}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        {/if}
    </div>
</div>

{#if showAllocationPie}
    <div class="mt-4 border-t border-gray-700 pt-4">
        {#if portfolioPieData.labels.length > 0}
            <PieChart
                labels={portfolioPieData.labels}
                data={portfolioPieData.data}
                colors={portfolioPieData.colors}
                pieSize={200}
                animate={false}
                legendLayout="side"
                valueFormat={value => formatCurrency(value)}
            />
        {:else}
            <div class="py-4 text-center text-sm text-gray-400">No holdings to chart</div>
        {/if}
    </div>
{/if}

{#if companies && company.portfolio?.player_companies && company.portfolio.player_companies.size > 0}
    <div class="mt-4 border-t border-gray-700 pt-4">
        <div class="mb-2 flex items-center text-xs text-gray-400">
            Stakes in other companies
            <MetricTooltip
                text={`Shares in other player companies owned by ${companyLabel}. Percentage is of that company's total shares. Value is based on each company's current share price and is included in net worth. This is separate from an acquisition, which merges the other company into yours.`}
            />
        </div>
        <div class="space-y-2">
            {#each Array.from(company.portfolio.player_companies.entries()) as [founderId, shares]}
                {@const targetCompany = getCompanyByFounderId(companies, founderId) ?? companies.get(founderId)}
                {@const outstanding = targetCompany?.sharesOutstanding ?? 0}
                {@const pct = outstanding > 0 ? (100 * shares) / outstanding : 0}
                {#if targetCompany && shares > 0}
                    {#if showComparison && companies}
                        <ComparisonValueTooltip
                            title={`Stake in ${targetCompany.name}`}
                            rows={comparisonRowsStakesInTarget(
                                sorted,
                                viewerFounderId,
                                founderId,
                                companies,
                                macro,
                                formatCurrency
                            )}
                            triggerClass={portfolioTriggerClass}
                        >
                            {@const stakeMv = isBitcoinStandard
                                ? shares * targetCompany.sharePrice
                                : toNumeraireForDisplay(shares * targetCompany.sharePrice, macro)}
                            <div class="text-sm">
                                <div class="flex items-baseline justify-between">
                                    <span class="font-medium">{targetCompany.name}</span>
                                    <span class="text-gray-400">
                                        <CompactNumber value={shares} /> shares {outstanding > 0
                                            ? `(${pct.toFixed(1)}%)`
                                            : ''}
                                    </span>
                                </div>
                                <div class="-mt-1 text-xs text-gray-500">
                                    <CurrencyAmount
                                        value={formatCurrency(stakeMv)}
                                        scaleAmount={stakeMv}
                                        scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                                    />
                                </div>
                            </div>
                        </ComparisonValueTooltip>
                    {:else}
                        {@const stakeMv = isBitcoinStandard
                            ? shares * targetCompany.sharePrice
                            : toNumeraireForDisplay(shares * targetCompany.sharePrice, macro)}
                        <div class="flex items-baseline justify-between text-sm">
                            <span class="font-medium">{targetCompany.name}</span>
                            <span class="text-gray-400">
                                <CompactNumber value={shares} /> shares {outstanding > 0 ? `(${pct.toFixed(1)}%)` : ''}
                            </span>
                        </div>
                        <div class="-mt-1 text-xs text-gray-500">
                            <CurrencyAmount
                                value={formatCurrency(stakeMv)}
                                scaleAmount={stakeMv}
                                scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                            />
                        </div>
                    {/if}
                {/if}
            {/each}
        </div>
    </div>
{/if}
