<script lang="ts">
    import { currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import { calculateLoanCost, calculateCreditAvailability } from '$lib/game/market/loans';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil, formatLargeCurrency } from '$lib/utils/currencyFormatting';
    import { formatBitcoinAmount } from '$lib/game/utils/currencyDisplay';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    let formatSharePrice = $derived((amount: number | null | undefined) => formatSharePriceUtil(amount, macro, mode));
</script>

{#if company && macro}
    <div class="space-y-6">
        <!-- Company Overview -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Company Overview</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Company Name</div>
                    <div class="text-lg font-semibold">{company.name}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Industry</div>
                    <div class="text-lg font-semibold">{INDUSTRIES[company.industry]?.name || company.industry}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Location</div>
                    <div class="text-lg font-semibold">{LOCATIONS[company.location]?.name || company.location}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Status</div>
                    <div class="text-lg font-semibold capitalize">{company.status}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Market Share
                        <MetricTooltip text="Your company's percentage share of the total market in your industry. Updated weekly and influenced by product quality, brand strength, revenue growth, and other performance factors. Higher market share typically leads to more revenue and competitive advantage." />
                    </div>
                    <div class="text-lg font-semibold">{company.marketShare.toFixed(3)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Product Quality
                        <MetricTooltip text="A measure of your product's quality on a scale of 0-100. Higher quality improves customer satisfaction, brand strength, and can increase revenue." />
                    </div>
                    <div class="text-lg font-semibold">{company.productQuality.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Brand Strength
                        <MetricTooltip text="The strength of your company's brand on a scale of 0-100. Strong brands command premium prices and customer loyalty, improving revenue and market position." />
                    </div>
                    <div class="text-lg font-semibold">{company.brandStrength.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Revenue Growth
                        <MetricTooltip text="The annual percentage rate at which your company's revenue is growing. Positive growth indicates expansion, while negative growth suggests declining business." />
                    </div>
                    <div class="text-lg font-semibold">
                        {(company.revenueGrowthRate * 100).toFixed(1)}%
                    </div>
                </div>
            </div>
        </div>

        <!-- Financials -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Financials</h2>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Revenue
                        <MetricTooltip text="The total income your company generates per day from sales and services. This is your primary source of cash flow." />
                    </div>
                    <div class="text-lg font-semibold text-green-400">
                        <CurrencyAmount value={formatCurrency(company.dailyRevenue)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Costs
                        <MetricTooltip text="The total expenses your company incurs per day, including payroll, infrastructure, debt service, R&D, marketing, and other operational costs." />
                    </div>
                    <div class="text-lg font-semibold text-red-400">
                        <CurrencyAmount value={formatCurrency(company.dailyCosts.total)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Profit
                        <MetricTooltip text="Daily Revenue minus Daily Costs. Positive values mean your company is profitable; negative values indicate losses." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatCurrency(company.dailyRevenue - company.dailyCosts.total)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Valuation
                        <MetricTooltip text="The market value of your company, calculated based on annual revenue, growth rate, profitability, tech leadership, market sentiment, and monetary standard. This represents what investors believe your company is worth." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.valuation)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Share Price
                        <MetricTooltip text="The current market price per share of your company's stock. Calculated as Valuation divided by 1,000,000 shares outstanding." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatSharePrice(company.sharePrice)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Profit Margin
                        <MetricTooltip text="The percentage of revenue that remains as profit after all costs. Calculated as (Revenue - Costs) / Revenue. Higher margins indicate more efficient operations." />
                    </div>
                    <div class="text-lg font-semibold">
                        {(company.profitMargin * 100).toFixed(1)}%
                    </div>
                </div>
            </div>
        </div>

        <!-- Portfolio -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Portfolio</h2>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Stock Index
                        <MetricTooltip text="Number of stock index shares owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.stock_index.toFixed(2)} shares
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount value={formatCurrency(company.portfolio.stock_index * macro.assetPrices.stockIndex)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bond Index
                        <MetricTooltip text="Number of bond index shares owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.bond_index.toFixed(2)} shares
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount value={formatCurrency(company.portfolio.bond_index * macro.assetPrices.bondIndex)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Gold
                        <MetricTooltip text="Amount of gold (in ounces) owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.gold.toFixed(2)} oz
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount value={formatCurrency(company.portfolio.gold * macro.assetPrices.gold)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bitcoin
                        <MetricTooltip text="Amount of Bitcoin owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatBitcoinAmount(company.portfolio.bitcoin)} />
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount value={formatCurrency(company.portfolio.bitcoin * macro.assetPrices.bitcoin)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Real Estate
                        <MetricTooltip text="Number of real estate units owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.real_estate.toFixed(2)} units
                    </div>
                    <div class="text-xs text-gray-500">
                        <CurrencyAmount value={formatCurrency(company.portfolio.real_estate * macro.assetPrices.realEstate)} />
                    </div>
                </div>
            </div>
        </div>

        <!-- Credit & Loans -->
        {#if macro}
            {@const loanAnalysis = calculateLoanCost(1_000_000, macro.interestRate + 0.02, macro)}
            {@const availableCredit = calculateCreditAvailability(company, macro)}
            <div class="game-panel p-6">
                <h2 class="text-2xl font-bold mb-4">Credit & Loans</h2>
                <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Credit Line
                        <MetricTooltip text="The maximum amount of credit available to your company. Typically 50% of your valuation at the start of the year. Under Bitcoin standard, credit requires Bitcoin collateral." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.creditLine)} /></div>
                    <div class="text-xs text-gray-500">
                        Available: <CurrencyAmount value={formatCurrency(company.creditLine - company.creditUsed)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Total Debt
                        <MetricTooltip text="The total amount of money your company owes, including loans and credit used. Debt incurs interest costs that must be paid daily." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.totalDebt)} /></div>
                    <div class="text-xs text-gray-500">
                        Interest Rate: {(macro.interestRate * 100).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Loan Attractiveness
                        <MetricTooltip text="Whether taking a loan is financially attractive based on the real cost (interest rate adjusted for inflation/deflation). Under Bitcoin standard, loans are expensive due to BTC appreciation." />
                    </div>
                    <div class="text-lg font-semibold">
                        {loanAnalysis.attractive ? '✓ Attractive' : '✗ Expensive'}
                    </div>
                    <div class="text-xs text-gray-500">
                        Real Cost: {(loanAnalysis.realCost * 100).toFixed(1)}%
                    </div>
                </div>
                </div>
                {#if macro.monetaryStandard === 'bitcoin'}
                    <div class="mt-4 p-3 bg-orange-900/30 border border-orange-700 rounded">
                        <div class="text-sm text-orange-300">
                            ⚠️ Under Bitcoin standard, borrowing is expensive. Real cost includes BTC appreciation.
                            Credit requires Bitcoin collateral.
                        </div>
                    </div>
                {/if}
            </div>
        {/if}

        <!-- Macro Indicators -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">World Economy</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Global GDP
                        <MetricTooltip text={macro.monetaryStandard === 'bitcoin'
                            ? "Total global economic output in BTC. Grows with technological advancement (AI, fusion, etc.)."
                            : "Total global economic output in USD. Grows exponentially with technological advancement (AI, fusion, etc.)."} />
                    </div>
                    <div class="text-lg font-semibold">
                        {formatLargeCurrency(macro.globalGdp ?? 100_000_000_000_000, macro, mode)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        GDP Growth
                        <MetricTooltip text="The annual growth rate of the global Gross Domestic Product. Higher GDP growth indicates a stronger economy and can boost company revenues." />
                    </div>
                    <div class="text-lg font-semibold">
                        {(macro.gdpGrowthRate >= 1 ? (macro.gdpGrowthRate * 100).toFixed(0) : (macro.gdpGrowthRate * 100).toFixed(1))}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        {macro.monetaryStandard === 'bitcoin' ? 'Deflation' : 'Inflation'}
                        <MetricTooltip text={macro.monetaryStandard === 'bitcoin' 
                            ? "The rate at which prices decrease under Bitcoin standard. Bitcoin's fixed supply causes deflation as the economy grows, making money more valuable over time."
                            : "The rate at which prices increase. Inflation erodes purchasing power, making money less valuable over time."} />
                    </div>
                    <div class="text-lg font-semibold">
                        {macro.monetaryStandard === 'bitcoin'
                            ? `-${(macro.btcDeflationRate * 100).toFixed(1)}%`
                            : `+${(macro.inflationRate * 100).toFixed(1)}%`}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Unemployment
                        <MetricTooltip text="The percentage of the workforce that is unemployed. High unemployment can reduce consumer spending and economic growth." />
                    </div>
                    <div class="text-lg font-semibold">
                        {Math.min(100, Math.max(0, macro.unemploymentRate * 100)).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Monetary Standard
                        <MetricTooltip text="The current monetary system: Fiat (traditional currency), Transitional (mixed system), or Bitcoin (hard money standard). Bitcoin standard causes deflation and changes economic dynamics." />
                    </div>
                    <div class="text-lg font-semibold capitalize flex items-center gap-2">
                        {macro.monetaryStandard === 'bitcoin' ? '₿' : macro.monetaryStandard === 'transitional' ? '⚡' : '$'}
                        {macro.monetaryStandard}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Market Sentiment
                        <MetricTooltip text="Overall investor confidence and market mood on a scale of 0-100. Higher sentiment boosts asset prices and company valuations." />
                    </div>
                    <div class="text-lg font-semibold">
                        {(macro.marketSentiment * 100).toFixed(0)}/100
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bitcoin Adoption
                        <MetricTooltip text="The percentage of the global economy using Bitcoin as a monetary standard. Higher adoption accelerates the transition to Bitcoin standard." />
                    </div>
                    <div class="text-lg font-semibold">
                        {macro.bitcoinAdoption.toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Fiat Confidence
                        <MetricTooltip text="Public confidence in traditional fiat currency on a scale of 0-100. Lower confidence accelerates Bitcoin adoption and transition to Bitcoin standard." />
                    </div>
                    <div class="text-lg font-semibold">
                        {macro.fiatConfidence.toFixed(1)}/100
                    </div>
                </div>
            </div>
        </div>

        <!-- Asset Prices -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Asset Prices</h2>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Stock Index
                        <MetricTooltip text="Current market price of the stock index. Stocks represent ownership in companies and their prices fluctuate with market conditions and economic performance." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatCurrency(macro.assetPrices.stockIndex)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bond Index
                        <MetricTooltip text="Current market price of the bond index. Bonds are debt securities that pay interest. Prices are inversely related to interest rates." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatCurrency(macro.assetPrices.bondIndex)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Gold (oz)
                        <MetricTooltip text="Current market price of one ounce of gold. Gold is a traditional store of value and hedge against inflation." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatCurrency(macro.assetPrices.gold)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bitcoin
                        <MetricTooltip text={macro.monetaryStandard === 'bitcoin'
                            ? "Under bitcoin standard the unit of account is fixed: 1 BTC = 1 BTC."
                            : "Current market price of Bitcoin. Bitcoin is a decentralized digital currency with a fixed supply, making it a deflationary asset."} />
                    </div>
                    <div class="text-lg font-semibold">
                        {#if macro.monetaryStandard === 'bitcoin'}
                            <CurrencyAmount value="₿1" />
                        {:else}
                            <CurrencyAmount value={formatCurrency(macro.assetPrices.bitcoin)} />
                        {/if}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Real Estate
                        <MetricTooltip text="Current market price per unit of real estate. Real estate values are influenced by economic conditions, interest rates, and population growth." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatCurrency(macro.assetPrices.realEstate)} />
                    </div>
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading dashboard...</div>
    </div>
{/if}
