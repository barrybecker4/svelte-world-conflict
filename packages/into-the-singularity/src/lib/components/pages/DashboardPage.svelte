<script lang="ts">
    import { browser } from '$app/environment';
    import { gameState, currentCompany, macroState } from '#lib/stores/gameState.js';
    import { currencyMode } from '#lib/stores/currencyDisplay.js';
    import { INDUSTRIES, LOCATIONS } from '#lib/game/constants/index.js';
    import type { MacroState } from '#lib/game/types.js';
    import { calculateLoanCost } from '#lib/game/market/loans.js';
    import {
        formatCurrency as formatCurrencyUtil,
        formatSharePrice as formatSharePriceUtil,
        formatLargeCurrency
    } from '#lib/utils/currencyFormatting.js';
    import { getMacroTooltip } from '#lib/game/utils/macroTooltipCopy.js';
    import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
    import {
        getSharePriceTooltipCoreExplanation,
        getSharePriceMonetaryTooltipSupplement
    } from '#lib/game/company/purchasingPower.js';
    import { MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX } from '#lib/game/constants/gameConstants.js';
    import { CurrencyDisplay, formatBitcoinAmount, type CurrencyMode } from '#lib/game/utils/currencyDisplay.js';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import CompactNumber from '#lib/components/CompactNumber.svelte';
    import MacroRegimeReadouts from '#lib/components/MacroRegimeReadouts.svelte';
    import {
        loadDashboardSectionDisclosure,
        saveDashboardSectionDisclosure
    } from '#lib/client/dashboardSectionDisclosure.js';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let gameStateData = $derived($gameState);
    let mode = $derived($currencyMode);
    let isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
    let acquirerName = $derived(
        company?.status === 'acquired' && company?.acquiredByCompanyId && gameStateData
            ? (gameStateData.companies.get(company.acquiredByCompanyId)?.name ?? null)
            : null
    );

    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    let formatSharePrice = $derived((amount: number | null | undefined) => formatSharePriceUtil(amount, macro, mode));

    const dashboardGameDate = $derived(
        gameStateData?.currentDate != null ? deserializeDate(gameStateData.currentDate as Date | string) : new Date()
    );

    const dashboardSharePriceTooltip = $derived.by(() => {
        if (!company || !macro) return '';
        let t = getSharePriceTooltipCoreExplanation(company, macro);
        if (macro.monetaryStandard === 'bitcoin') {
            t +=
                ' ' +
                getSharePriceMonetaryTooltipSupplement(company, macro, dashboardGameDate, p => formatSharePrice(p));
        }
        return t;
    });

    const initialSections = browser
        ? loadDashboardSectionDisclosure()
        : { financials: true, credit: true, world: true };
    let finOpen = $state(initialSections.financials);
    let creditOpen = $state(initialSections.credit);
    let worldOpen = $state(initialSections.world);

    $effect(() => {
        if (!browser) return;
        saveDashboardSectionDisclosure({
            financials: finOpen,
            credit: creditOpen,
            world: worldOpen
        });
    });

    /** Scale matching on-screen compact suffixes: `formatLargeCurrency` uses M+ tiers; fiat median home uses `formatUSD` (K+). */
    function economyValueTooltipScale(
        amountNative: number,
        amountIsBtc: boolean,
        m: MacroState,
        displayMode: CurrencyMode
    ): number {
        if (amountIsBtc) return amountNative;
        if (m.monetaryStandard === 'bitcoin') {
            const p = new CurrencyDisplay('bitcoin').getBtcPrice(m);
            return p > 0 ? amountNative / p : 0;
        }
        if (displayMode === 'bitcoin') {
            const p = new CurrencyDisplay('bitcoin').getBtcPrice(m);
            return p > 0 ? amountNative / p : 0;
        }
        return amountNative;
    }

    function medianHomeScaleTooltipMode(m: MacroState, displayMode: CurrencyMode): 'compact' | 'usdFiat' {
        if (m.monetaryStandard === 'bitcoin' || displayMode === 'bitcoin') return 'compact';
        return 'usdFiat';
    }

    const dashboardWorldGdpRaw = $derived(
        macro
            ? macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null
                ? macro.globalGdpBtc
                : (macro.globalGdp ?? 100_000_000_000_000)
            : 0
    );
    const dashboardWorldGdpStoredAsBtc = $derived(
        !!(macro?.monetaryStandard === 'bitcoin' && macro?.globalGdpBtc != null)
    );
</script>

{#if company && macro}
    <div class="space-y-4">
        <div class="game-panel p-4">
            <h2 class="mb-2 text-xl font-bold">
                Company Overview
                {#if company.status === 'bankrupt'}
                    <span class="text-red-400">(Bankrupt)</span>
                {:else if company.status === 'acquired' && acquirerName}
                    <span class="text-amber-400">(acquired by {acquirerName})</span>
                {/if}
            </h2>
            <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div>
                    <div class="text-xs text-gray-400">Company Name</div>
                    <div class="text-base font-semibold">{company.name}</div>
                </div>
                <div>
                    <div class="text-xs text-gray-400">Industry</div>
                    <div class="text-base font-semibold">{INDUSTRIES[company.industry]?.name || company.industry}</div>
                </div>
                <div>
                    <div class="text-xs text-gray-400">Location</div>
                    <div class="text-base font-semibold">{LOCATIONS[company.location]?.name || company.location}</div>
                </div>
                <div>
                    <div class="text-xs text-gray-400">Status</div>
                    <div class="text-base font-semibold capitalize">{company.status}</div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Market Share
                        <MetricTooltip
                            text="Your company's percentage share of the total market in your industry. Updated weekly and influenced by product quality, brand strength, revenue growth, and other performance factors. Higher market share typically leads to more revenue and competitive advantage."
                        />
                    </div>
                    <div class="text-base font-semibold">{company.marketShare.toFixed(3)}%</div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Product Quality
                        <MetricTooltip
                            text="A measure of your product's quality on a scale of 0-100. Higher quality improves customer satisfaction, brand strength, and can increase revenue."
                        />
                    </div>
                    <div class="text-base font-semibold">{company.productQuality.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Brand Strength
                        <MetricTooltip
                            text="The strength of your company's brand on a scale of 0-100. Strong brands command premium prices and customer loyalty, improving revenue and market position."
                        />
                    </div>
                    <div class="text-base font-semibold">{company.brandStrength.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Revenue Growth
                        <MetricTooltip
                            text="The annual percentage rate at which your company's revenue is growing. Positive growth indicates expansion, while negative growth suggests declining business."
                        />
                    </div>
                    <div class="text-base font-semibold">
                        {(company.revenueGrowthRate * 100).toFixed(1)}%
                    </div>
                </div>
            </div>
        </div>

        <details class="dashboard-disclosure game-panel overflow-hidden rounded-lg" bind:open={finOpen}>
            <summary
                class="dashboard-disclosure-summary flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xl font-bold select-none [&::-webkit-details-marker]:hidden"
            >
                <span class="w-4 text-sm text-gray-500" aria-hidden="true">{finOpen ? '▼' : '▶'}</span>
                Financials
            </summary>
            <div class="px-4 pt-0 pb-4">
                <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Daily Revenue
                            <MetricTooltip
                                text="The total income your company generates per day from sales and services. This is your primary source of cash flow."
                            />
                        </div>
                        <div class="text-base font-semibold text-green-400">
                            <CurrencyAmount
                                value={formatCurrency(company.dailyRevenue)}
                                scaleAmount={company.dailyRevenue}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Daily Costs
                            <MetricTooltip
                                text="The total expenses your company incurs per day, including payroll, infrastructure, debt service, R&D, marketing, and other operational costs."
                            />
                        </div>
                        <div class="text-base font-semibold text-red-400">
                            <CurrencyAmount
                                value={formatCurrency(company.dailyCosts.total)}
                                scaleAmount={company.dailyCosts.total}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Daily Profit
                            <MetricTooltip
                                text="Daily Revenue minus Daily Costs. Positive values mean your company is profitable; negative values indicate losses."
                            />
                        </div>
                        <div class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatCurrency(company.dailyRevenue - company.dailyCosts.total)}
                                scaleAmount={company.dailyRevenue - company.dailyCosts.total}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Valuation
                            <MetricTooltip
                                text="The market value of your company, calculated based on annual revenue, growth rate, profitability, tech leadership, market sentiment, and monetary standard. This represents what investors believe your company is worth."
                            />
                        </div>
                        <div class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatCurrency(company.valuation)}
                                scaleAmount={company.valuation}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Share Price
                            <MetricTooltip text={dashboardSharePriceTooltip} />
                        </div>
                        <div class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatSharePrice(company.sharePrice)}
                                scaleAmount={company.sharePrice}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Profit Margin
                            <MetricTooltip
                                text="The percentage of revenue that remains as profit after all costs. Calculated as (Revenue - Costs) / Revenue. Higher margins indicate more efficient operations."
                            />
                        </div>
                        <div class="text-base font-semibold">
                            {(company.profitMargin * 100).toFixed(1)}%
                        </div>
                    </div>
                </div>
            </div>
        </details>

        {#if macro}
            {@const loanAnalysis = calculateLoanCost(1_000_000, macro.interestRate + 0.02, macro)}
            <details class="dashboard-disclosure game-panel overflow-hidden rounded-lg" bind:open={creditOpen}>
                <summary
                    class="dashboard-disclosure-summary flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xl font-bold select-none [&::-webkit-details-marker]:hidden"
                >
                    <span class="w-4 text-sm text-gray-500" aria-hidden="true">{creditOpen ? '▼' : '▶'}</span>
                    Credit & Loans
                </summary>
                <div class="px-4 pt-0 pb-4">
                    <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Credit Line
                                <MetricTooltip
                                    text="The maximum amount of credit available to your company. Typically 10% of your valuation at the start of the year. Under Bitcoin standard, credit requires Bitcoin collateral."
                                />
                            </div>
                            <div class="text-base font-semibold">
                                <CurrencyAmount
                                    value={isBitcoinStandard
                                        ? formatBitcoinAmount(company.creditLine)
                                        : formatCurrency(company.creditLine)}
                                    scaleAmount={company.creditLine}
                                    scaleTooltipMode={currencyScaleMode}
                                />
                            </div>
                            <div class="mt-0.5 text-xs text-gray-500">
                                Available: <CurrencyAmount
                                    value={isBitcoinStandard
                                        ? formatBitcoinAmount(company.creditLine - company.creditUsed)
                                        : formatCurrency(company.creditLine - company.creditUsed)}
                                    scaleAmount={company.creditLine - company.creditUsed}
                                    scaleTooltipMode={currencyScaleMode}
                                />
                            </div>
                        </div>
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Total Debt
                                <MetricTooltip
                                    text="The total amount of money your company owes, including loans and credit used. Debt incurs interest costs that must be paid daily."
                                />
                            </div>
                            <div class="text-base font-semibold">
                                <CurrencyAmount
                                    value={isBitcoinStandard
                                        ? formatBitcoinAmount(company.totalDebt)
                                        : formatCurrency(company.totalDebt)}
                                    scaleAmount={company.totalDebt}
                                    scaleTooltipMode={currencyScaleMode}
                                />
                            </div>
                            <div class="mt-0.5 text-xs text-gray-500">
                                Interest Rate: {(macro.interestRate * 100).toFixed(1)}%
                            </div>
                        </div>
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Loan Attractiveness
                                <MetricTooltip
                                    text="Whether taking a loan is financially attractive based on the real cost (interest rate adjusted for inflation/deflation). Under Bitcoin standard, loans are expensive due to BTC appreciation."
                                />
                            </div>
                            <div class="text-base font-semibold">
                                {loanAnalysis.attractive ? '✓ Attractive' : '✗ Expensive'}
                            </div>
                            <div class="mt-0.5 text-xs text-gray-500">
                                Real Cost: {(loanAnalysis.realCost * 100).toFixed(1)}%
                            </div>
                        </div>
                    </div>
                    {#if macro.monetaryStandard === 'bitcoin'}
                        <div class="mt-3 rounded border border-orange-700 bg-orange-900/30 p-2">
                            <div class="text-xs text-orange-300">
                                ⚠️ Under Bitcoin standard, borrowing is expensive. Real cost includes BTC appreciation.
                                Credit requires Bitcoin collateral.
                            </div>
                        </div>
                    {/if}
                </div>
            </details>
        {/if}

        <details class="dashboard-disclosure game-panel overflow-hidden rounded-lg" bind:open={worldOpen}>
            <summary
                class="dashboard-disclosure-summary flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xl font-bold select-none [&::-webkit-details-marker]:hidden"
            >
                <span class="w-4 text-sm text-gray-500" aria-hidden="true">{worldOpen ? '▼' : '▶'}</span>
                World Economy
            </summary>
            <div class="px-4 pt-0 pb-4">
                <div class="mb-3">
                    <MacroRegimeReadouts
                        {macro}
                        inflationVolatilityMultiplier={gameStateData?.config.inflationVolatilityMultiplier}
                    />
                </div>
                <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Global GDP
                            <MetricTooltip text={getMacroTooltip('globalGdp', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatLargeCurrency(dashboardWorldGdpRaw, macro, mode)}
                                scaleAmount={economyValueTooltipScale(
                                    dashboardWorldGdpRaw,
                                    dashboardWorldGdpStoredAsBtc,
                                    macro,
                                    mode
                                )}
                                scaleTooltipMode="compact"
                            />
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            {macro.monetaryStandard === 'bitcoin' ? 'Real output growth' : 'GDP Growth'}
                            <MetricTooltip text={getMacroTooltip('gdpGrowthRate', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {macro.gdpGrowthRate >= 1
                                ? (macro.gdpGrowthRate * 100).toFixed(0)
                                : (macro.gdpGrowthRate * 100).toFixed(1)}%
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Inflation
                            <MetricTooltip text={getMacroTooltip('inflation', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {macro.monetaryStandard === 'bitcoin'
                                ? `-${(macro.btcDeflationRate * 100).toFixed(1)}%`
                                : `+${(macro.inflationRate * 100).toFixed(1)}%`}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Unemployment
                            <MetricTooltip text={getMacroTooltip('unemployment', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {Math.min(100, Math.max(0, macro.unemploymentRate * 100)).toFixed(1)}%
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Debt/GDP
                            <MetricTooltip text={getMacroTooltip('debtToGdp', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {(macro.debtToGdp * 100).toFixed(0)}%
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Energy Throughput
                            <MetricTooltip text={getMacroTooltip('energyThroughput', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            <CompactNumber value={macro.energyThroughputTwPerDay ?? 18} /> TW/day
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Median Home {mode === 'bitcoin' || macro.monetaryStandard === 'bitcoin' ? '(₿)' : ''}
                            <MetricTooltip text={getMacroTooltip('medianHomePrice', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {#if macro.monetaryStandard === 'bitcoin' && macro.medianHomePriceBtc != null}
                                <CurrencyAmount
                                    value={formatCurrencyUtil(macro.medianHomePriceBtc, macro, mode)}
                                    scaleAmount={economyValueTooltipScale(macro.medianHomePriceBtc, true, macro, mode)}
                                    scaleTooltipMode={medianHomeScaleTooltipMode(macro, mode)}
                                />
                            {:else if macro.assetPrices?.realEstate != null}
                                {@const medianUsd =
                                    (macro.assetPrices.realEstate ?? 0) * MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX}
                                <CurrencyAmount
                                    value={formatCurrencyUtil(medianUsd, macro, mode)}
                                    scaleAmount={economyValueTooltipScale(medianUsd, false, macro, mode)}
                                    scaleTooltipMode={medianHomeScaleTooltipMode(macro, mode)}
                                />
                            {:else}
                                —
                            {/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Monetary Standard
                            <MetricTooltip text={getMacroTooltip('monetaryStandard', macro.monetaryStandard)} />
                        </div>
                        <div class="flex items-center gap-2 text-base font-semibold capitalize">
                            {macro.monetaryStandard === 'bitcoin'
                                ? '₿'
                                : macro.monetaryStandard === 'transitional'
                                  ? '⚡'
                                  : '$'}
                            {macro.monetaryStandard}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Market Sentiment
                            <MetricTooltip text={getMacroTooltip('marketSentiment', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {(macro.marketSentiment * 100).toFixed(0)}/100
                        </div>
                    </div>
                    {#if macro.monetaryStandard !== 'bitcoin'}
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Bitcoin Adoption
                                <MetricTooltip text={getMacroTooltip('bitcoinAdoption', macro.monetaryStandard)} />
                            </div>
                            <div class="text-base font-semibold">
                                {macro.bitcoinAdoption.toFixed(1)}%
                            </div>
                        </div>
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Fiat Confidence
                                <MetricTooltip text={getMacroTooltip('fiatConfidence', macro.monetaryStandard)} />
                            </div>
                            <div class="text-base font-semibold">
                                {macro.fiatConfidence.toFixed(1)}/100
                            </div>
                        </div>
                    {/if}
                </div>
            </div>
        </details>
    </div>
{/if}
{#if !company || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading dashboard...</div>
    </div>
{/if}

<style>
    .dashboard-disclosure-summary:focus-visible {
        outline: 2px solid rgb(59 130 246);
        outline-offset: 2px;
    }
</style>
