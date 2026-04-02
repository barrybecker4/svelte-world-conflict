<script lang="ts">
    import { browser } from '$app/environment';
    import type { Company, MacroState } from '$lib/game/types';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import { formatEmployeeCount } from '$lib/game/utils/companyUtils';
    import { formatBitcoinAmountOrThrow } from '$lib/game/utils/currencyDisplay';
    import { getStatutoryBracketRate } from '$lib/game/company/formulas';
    import { getPurchasingPowerTooltipSentence } from '$lib/game/company/purchasingPower';
    import { DAYS_PER_YEAR } from '$lib/game/constants/gameConstants';
    import {
        loadCompanyPageSectionDisclosure,
        saveCompanyPageSectionDisclosure
    } from '$lib/client/companyPageSectionDisclosure';

    interface Props {
        selectedCompany: Company;
        macro: MacroState | null;
        formatCurrency: (amount: number | null | undefined) => string;
    }

    let { selectedCompany, macro, formatCurrency }: Props = $props();

    const initialFm = browser ? loadCompanyPageSectionDisclosure() : { financialMetricsOpen: false };
    let financialMetricsOpen = $state(initialFm.financialMetricsOpen);

    $effect(() => {
        if (!browser) return;
        saveCompanyPageSectionDisclosure({ financialMetricsOpen });
    });

    const annualRevenue = $derived(selectedCompany.trailingAnnualRevenue || selectedCompany.dailyRevenue * 365);
    const dailyProfit = $derived(selectedCompany.dailyRevenue - selectedCompany.dailyCosts.total);
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const cashDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.cash, macro, 'Cash')
            : formatCurrency(selectedCompany.cash)
    );
    const netWorthDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.netWorth, macro, 'Net worth')
            : formatCurrency(selectedCompany.netWorth)
    );
    const totalDebtDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.totalDebt ?? 0, macro, 'Total debt')
            : formatCurrency(selectedCompany.totalDebt)
    );
    const creditLineDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow(selectedCompany.creditLine ?? 0, macro, 'Credit line')
            : formatCurrency(selectedCompany.creditLine)
    );
    const creditAvailableDisplay = $derived(
        isBitcoinStandard
            ? formatBitcoinAmountOrThrow((selectedCompany.creditLine ?? 0) - (selectedCompany.creditUsed ?? 0), macro, 'Credit available')
            : formatCurrency((selectedCompany.creditLine ?? 0) - (selectedCompany.creditUsed ?? 0))
    );
    const dailyCostsTooltip = $derived.by(() => {
        const base =
            'The total expenses your company incurs per day, including payroll, infrastructure, debt service, R&D, marketing, and other operational costs.';
        if (!macro) return base;
        return `${base} ${getPurchasingPowerTooltipSentence(macro)}`;
    });

    const corporateTaxRateDisplay = $derived.by(() => {
        if (macro?.corporateTaxPolicy === 'progressive') {
            let statutory = selectedCompany.statutoryCorporateTaxRate;
            if (statutory == null || statutory < 0 || statutory > 1) {
                const annualRevenueEst =
                    (selectedCompany.trailingAnnualRevenue ?? 0) > 0
                        ? selectedCompany.trailingAnnualRevenue!
                        : selectedCompany.dailyRevenue * DAYS_PER_YEAR;
                const preTaxDailyCosts =
                    selectedCompany.dailyCosts.total - (selectedCompany.taxesPaidDaily ?? 0);
                const annualProfitEst = annualRevenueEst - preTaxDailyCosts * DAYS_PER_YEAR;
                statutory = getStatutoryBracketRate(annualProfitEst, macro) ?? undefined;
            }
            if (statutory != null && statutory >= 0 && statutory <= 1) {
                return `${(statutory * 100).toFixed(0)}%`;
            }
            const effective = selectedCompany.effectiveCorporateTaxRate;
            if (effective != null && effective >= 0 && effective <= 1) {
                return `${(effective * 100).toFixed(1)}%`;
            }
            return 'Progressive (10–40%)';
        }
        const baseRate = macro?.corporateTaxRateFlat ?? 0.15;
        return `${(baseRate * 100).toFixed(1)}%`;
    });
</script>

<details class="game-panel overflow-hidden rounded-lg" bind:open={financialMetricsOpen}>
    <summary
        class="fm-disclosure-summary text-xl font-bold cursor-pointer list-none px-4 py-3 flex items-center gap-2 select-none [&::-webkit-details-marker]:hidden"
    >
        <span class="text-gray-500 text-sm w-4" aria-hidden="true">{financialMetricsOpen ? '▼' : '▶'}</span>
        Financial Metrics
    </summary>
    <div class="px-4 pb-4 pt-0">
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Cash
                    <MetricTooltip text="Liquid cash available to the company. Cash is used for operations, investments, and can be held as reserves." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={cashDisplay} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Credit Line
                    <MetricTooltip text="The maximum amount of credit available to your company. Typically 10% of your valuation at the start of the year. Under Bitcoin standard, credit requires Bitcoin collateral." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={creditLineDisplay} /></div>
                <div class="text-xs text-gray-500 mt-0.5">
                    Available: <CurrencyAmount value={creditAvailableDisplay} />
                </div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Total Debt
                    <MetricTooltip text="The total amount of money your company owes, including loans and credit used. Debt incurs interest costs that must be paid daily." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={totalDebtDisplay} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Daily Revenue
                    <MetricTooltip text="The total income your company generates per day from sales and services. This is your primary source of cash flow." />
                </div>
                <div class="text-base font-semibold text-green-400"><CurrencyAmount value={formatCurrency(selectedCompany.dailyRevenue)} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Daily Costs
                    <MetricTooltip text={dailyCostsTooltip} />
                </div>
                <div class="text-base font-semibold text-red-400"><CurrencyAmount value={formatCurrency(selectedCompany.dailyCosts.total)} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Daily Profit
                    <MetricTooltip text="Daily Revenue minus Daily Costs. Positive values mean your company is profitable; negative values indicate losses." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(dailyProfit)} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Annual Revenue
                    <MetricTooltip text="Total revenue generated over the past year (trailing annual revenue). This is used in valuation calculations." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(annualRevenue)} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Valuation
                    <MetricTooltip text="The market value of your company, calculated based on annual revenue, growth rate, profitability, tech leadership, market sentiment, and monetary standard. This represents what investors believe your company is worth." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={isBitcoinStandard ? formatBitcoinAmountOrThrow(selectedCompany.valuation, macro, 'Valuation') : formatCurrency(selectedCompany.valuation)} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Net Worth
                    <MetricTooltip text="The total financial position of the company: Cash + Valuation + Portfolio Value - Total Debt. This represents the company's true financial worth including all assets and liabilities." />
                </div>
                <div class="text-base font-semibold"><CurrencyAmount value={netWorthDisplay} /></div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Profit Margin
                    <MetricTooltip text="The percentage of revenue that remains as profit after all costs. Calculated as (Revenue - Costs) / Revenue. Higher margins indicate more efficient operations." />
                </div>
                <div class="text-base font-semibold">{(selectedCompany.profitMargin * 100).toFixed(1)}%</div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Corporate Tax Rate
                    <MetricTooltip text="Effective corporate tax rate on positive profit, including income tax and the annual base fee, expressed as a percentage of pre-tax profit." />
                </div>
                <div class="text-base font-semibold">{corporateTaxRateDisplay}</div>
            </div>
            <div>
                <div class="text-xs text-gray-400 flex items-center">
                    Human Employees
                    <MetricTooltip text="Total number of human employees working for the company. Human employees require salaries and benefits." />
                </div>
                <div class="text-base font-semibold">{formatEmployeeCount(selectedCompany.humanEmployees)}</div>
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
