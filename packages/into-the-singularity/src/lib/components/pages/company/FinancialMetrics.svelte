<script lang="ts">
    import { browser } from '$app/environment';
    import type { Company, MacroState } from '#lib/game/types.js';
    import { MetricTooltip, CurrencyAmount, ComparisonValueTooltip } from 'shared-ui';
    import { formatEmployeeCount } from '#lib/game/utils/companyUtils.js';
    import { formatBitcoinAmountOrThrow } from '#lib/game/utils/currencyDisplay.js';
    import { formatCorporateTaxRateDisplay } from '#lib/game/company/corporateTaxRateDisplay.js';
    import { getPurchasingPowerTooltipSentence } from '#lib/game/company/purchasingPower.js';
    import { DAYS_PER_YEAR } from '#lib/game/constants/gameConstants.js';
    import {
        sortCompaniesForComparison,
        comparisonRowsFinancialCash,
        comparisonRowsFinancialCreditLine,
        comparisonRowsFinancialCreditAvailable,
        comparisonRowsFinancialTotalDebt,
        comparisonRowsFinancialDailyRevenue,
        comparisonRowsFinancialDailyCosts,
        comparisonRowsFinancialDailyProfit,
        comparisonRowsFinancialAnnualRevenue,
        comparisonRowsFinancialValuation,
        comparisonRowsFinancialNetWorth,
        comparisonRowsFinancialProfitMargin,
        comparisonRowsFinancialCorporateTaxRate,
        comparisonRowsFinancialHumanEmployees
    } from '#lib/client/companyComparisonRows.js';
    import {
        loadCompanyPageSectionDisclosure,
        saveCompanyPageSectionDisclosure
    } from '#lib/client/companyPageSectionDisclosure.js';

    interface Props {
        selectedCompany: Company;
        macro: MacroState | null;
        formatCurrency: (amount: number | null | undefined) => string;
        allCompanies?: Company[];
        viewerFounderId?: string | null;
    }

    let { selectedCompany, macro, formatCurrency, allCompanies = undefined, viewerFounderId = null }: Props = $props();

    const showComparison = $derived((allCompanies?.length ?? 0) > 1);
    const sorted = $derived(sortCompaniesForComparison(allCompanies ?? [], viewerFounderId ?? null));

    const initialFm = browser ? loadCompanyPageSectionDisclosure() : { financialMetricsOpen: false };
    let financialMetricsOpen = $state(initialFm.financialMetricsOpen);

    $effect(() => {
        if (!browser) return;
        saveCompanyPageSectionDisclosure({ financialMetricsOpen });
    });

    const annualRevenue = $derived(selectedCompany.trailingAnnualRevenue || selectedCompany.dailyRevenue * 365);
    const dailyProfit = $derived(selectedCompany.dailyRevenue - selectedCompany.dailyCosts.total);
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
    const cashDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.cash, macro, 'Cash')
            : formatCurrency(selectedCompany.cash)
    );
    const netWorthDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.netWorth, macro, 'Net worth', 'none')
            : formatCurrency(selectedCompany.netWorth)
    );
    const netWorthTooltipText = $derived(
        isBitcoinStandard
            ? `The total financial position of the company: Cash + Valuation + Portfolio Value - Total Debt. This represents the company's true financial worth including all assets and liabilities. Under a Bitcoin standard this sum is priced in BTC across those components; it can exceed the global coin cap because most of it is operating equity and other assets marked in bitcoin, not literal on-chain holdings. The supply cap limits mined coins, not how large balance-sheet wealth can be when expressed in BTC.`
            : `The total financial position of the company: Cash + Valuation + Portfolio Value - Total Debt. This represents the company's true financial worth including all assets and liabilities.`
    );
    const totalDebtDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.totalDebt ?? 0, macro, 'Total debt', 'none')
            : formatCurrency(selectedCompany.totalDebt)
    );
    const creditLineDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.creditLine ?? 0, macro, 'Credit line', 'none')
            : formatCurrency(selectedCompany.creditLine)
    );
    const creditAvailableDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(
                  (selectedCompany.creditLine ?? 0) - (selectedCompany.creditUsed ?? 0),
                  macro,
                  'Credit available',
                  'none'
              )
            : formatCurrency((selectedCompany.creditLine ?? 0) - (selectedCompany.creditUsed ?? 0))
    );
    const dailyCostsTooltip = $derived.by(() => {
        const base =
            'The total expenses your company incurs per day, including payroll, infrastructure, debt service, R&D, marketing, and other operational costs.';
        if (!macro) return base;
        return `${base} ${getPurchasingPowerTooltipSentence(macro)}`;
    });

    const corporateTaxRateDisplay = $derived(formatCorporateTaxRateDisplay(selectedCompany, macro));
</script>

<details class="game-panel overflow-hidden rounded-lg" bind:open={financialMetricsOpen}>
    <summary
        class="fm-disclosure-summary flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xl font-bold select-none [&::-webkit-details-marker]:hidden"
    >
        <span class="w-4 text-sm text-gray-500" aria-hidden="true">{financialMetricsOpen ? '▼' : '▶'}</span>
        Financial Metrics
    </summary>
    <div class="px-4 pt-0 pb-4">
        <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Cash
                    <MetricTooltip
                        text="Liquid cash available to the company. Cash is used for operations, investments, and can be held as reserves."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Cash"
                        rows={comparisonRowsFinancialCash(sorted, viewerFounderId, macro, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={cashDisplay}
                                scaleAmount={selectedCompany.cash}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={cashDisplay}
                            scaleAmount={selectedCompany.cash}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Credit Line
                    <MetricTooltip
                        text="The maximum amount of credit available to your company. Typically 10% of your valuation at the start of the year. Under Bitcoin standard, credit requires Bitcoin collateral."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Credit line"
                        rows={comparisonRowsFinancialCreditLine(sorted, viewerFounderId, macro, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={creditLineDisplay}
                                scaleAmount={selectedCompany.creditLine ?? 0}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={creditLineDisplay}
                            scaleAmount={selectedCompany.creditLine ?? 0}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
                <div class="mt-0.5 text-xs text-gray-500">
                    {#if showComparison}
                        <span>Available: </span>
                        <ComparisonValueTooltip
                            title="Credit available"
                            rows={comparisonRowsFinancialCreditAvailable(
                                sorted,
                                viewerFounderId,
                                macro,
                                formatCurrency
                            )}
                        >
                            <CurrencyAmount
                                value={creditAvailableDisplay}
                                scaleAmount={(selectedCompany.creditLine ?? 0) - (selectedCompany.creditUsed ?? 0)}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </ComparisonValueTooltip>
                    {:else}
                        Available: <CurrencyAmount
                            value={creditAvailableDisplay}
                            scaleAmount={(selectedCompany.creditLine ?? 0) - (selectedCompany.creditUsed ?? 0)}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    {/if}
                </div>
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Total Debt
                    <MetricTooltip
                        text="The total amount of money your company owes, including loans and credit used. Debt incurs interest costs that must be paid daily."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Total debt"
                        rows={comparisonRowsFinancialTotalDebt(sorted, viewerFounderId, macro, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={totalDebtDisplay}
                                scaleAmount={selectedCompany.totalDebt ?? 0}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={totalDebtDisplay}
                            scaleAmount={selectedCompany.totalDebt ?? 0}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Daily Revenue
                    <MetricTooltip
                        text="The total income your company generates per day from sales and services. This is your primary source of cash flow."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Daily revenue"
                        rows={comparisonRowsFinancialDailyRevenue(sorted, viewerFounderId, formatCurrency)}
                    >
                        <span class="text-base font-semibold text-green-400">
                            <CurrencyAmount
                                value={formatCurrency(selectedCompany.dailyRevenue)}
                                scaleAmount={selectedCompany.dailyRevenue}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold text-green-400">
                        <CurrencyAmount
                            value={formatCurrency(selectedCompany.dailyRevenue)}
                            scaleAmount={selectedCompany.dailyRevenue}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Daily Costs
                    <MetricTooltip text={dailyCostsTooltip} />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Daily costs"
                        rows={comparisonRowsFinancialDailyCosts(sorted, viewerFounderId, formatCurrency)}
                    >
                        <span class="text-base font-semibold text-red-400">
                            <CurrencyAmount
                                value={formatCurrency(selectedCompany.dailyCosts.total)}
                                scaleAmount={selectedCompany.dailyCosts.total}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold text-red-400">
                        <CurrencyAmount
                            value={formatCurrency(selectedCompany.dailyCosts.total)}
                            scaleAmount={selectedCompany.dailyCosts.total}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Daily Profit
                    <MetricTooltip
                        text="Daily Revenue minus Daily Costs. Positive values mean your company is profitable; negative values indicate losses."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Daily profit"
                        rows={comparisonRowsFinancialDailyProfit(sorted, viewerFounderId, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatCurrency(dailyProfit)}
                                scaleAmount={dailyProfit}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={formatCurrency(dailyProfit)}
                            scaleAmount={dailyProfit}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Annual Revenue
                    <MetricTooltip
                        text="Total revenue generated over the past year (trailing annual revenue). This is used in valuation calculations."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Annual revenue"
                        rows={comparisonRowsFinancialAnnualRevenue(sorted, viewerFounderId, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={formatCurrency(annualRevenue)}
                                scaleAmount={annualRevenue}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={formatCurrency(annualRevenue)}
                            scaleAmount={annualRevenue}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Valuation
                    <MetricTooltip
                        text="The market value of your company, calculated based on annual revenue, growth rate, profitability, tech leadership, market sentiment, and monetary standard. This represents what investors believe your company is worth."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Valuation"
                        rows={comparisonRowsFinancialValuation(sorted, viewerFounderId, macro, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={isBitcoinStandard
                                    ? formatBitcoinAmountOrThrow(selectedCompany.valuation, macro, 'Valuation', 'none')
                                    : formatCurrency(selectedCompany.valuation)}
                                scaleAmount={selectedCompany.valuation}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={isBitcoinStandard
                                ? formatBitcoinAmountOrThrow(selectedCompany.valuation, macro, 'Valuation', 'none')
                                : formatCurrency(selectedCompany.valuation)}
                            scaleAmount={selectedCompany.valuation}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Net Worth
                    <MetricTooltip text={netWorthTooltipText} />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Net worth"
                        rows={comparisonRowsFinancialNetWorth(sorted, viewerFounderId, macro, formatCurrency)}
                    >
                        <span class="text-base font-semibold">
                            <CurrencyAmount
                                value={netWorthDisplay}
                                scaleAmount={selectedCompany.netWorth}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={netWorthDisplay}
                            scaleAmount={selectedCompany.netWorth}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Profit Margin
                    <MetricTooltip
                        text="The percentage of revenue that remains as profit after all costs. Calculated as (Revenue - Costs) / Revenue. Higher margins indicate more efficient operations."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Profit margin"
                        rows={comparisonRowsFinancialProfitMargin(sorted, viewerFounderId)}
                    >
                        <span class="text-base font-semibold">{(selectedCompany.profitMargin * 100).toFixed(1)}%</span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">{(selectedCompany.profitMargin * 100).toFixed(1)}%</div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Corporate Tax Rate
                    <MetricTooltip
                        text="Effective corporate tax rate on positive profit, including income tax and the annual base fee, expressed as a percentage of pre-tax profit."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Corporate tax rate"
                        rows={comparisonRowsFinancialCorporateTaxRate(sorted, viewerFounderId, macro)}
                    >
                        <span class="text-base font-semibold">{corporateTaxRateDisplay}</span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">{corporateTaxRateDisplay}</div>
                {/if}
            </div>
            <div>
                <div class="flex items-center text-xs text-gray-400">
                    Human Employees
                    <MetricTooltip
                        text="Total number of human employees working for the company. Human employees require salaries and benefits."
                    />
                </div>
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Human employees"
                        rows={comparisonRowsFinancialHumanEmployees(sorted, viewerFounderId)}
                    >
                        <span class="text-base font-semibold">
                            {formatEmployeeCount(selectedCompany.humanEmployees)}
                        </span>
                    </ComparisonValueTooltip>
                {:else}
                    <div class="text-base font-semibold">{formatEmployeeCount(selectedCompany.humanEmployees)}</div>
                {/if}
            </div>
        </div>
    </div>
</details>

<style>
    .fm-disclosure-summary:focus-visible {
        outline: 2px solid rgb(59 130 246);
        outline-offset: 2px;
    }
</style>
