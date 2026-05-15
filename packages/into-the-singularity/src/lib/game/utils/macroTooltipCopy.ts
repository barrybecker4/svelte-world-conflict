import type { MonetaryStandard } from '../types/core';

export type MacroTooltipMetric =
    | 'globalGdp'
    | 'gdpGrowthRate'
    | 'inflation'
    | 'unemployment'
    | 'debtToGdp'
    | 'energyThroughput'
    | 'medianHomePrice'
    | 'interestRate'
    | 'marketSentiment'
    | 'bitcoinAdoption'
    | 'fiatConfidence'
    | 'monetaryStandard'
    | 'aiWorkforcePct'
    | 'aiProductivityGain'
    | 'politicalStability'
    | 'fearIndex'
    | 'globalPopulation'
    | 'biologicalHumanPopulation'
    | 'digitalHumanPopulation'
    | 'lifeExpectancy'
    | 'globalAIPopulation'
    | 'yearsElapsed'
    | 'general';

type MacroRegime = 'fiat' | 'transitional' | 'bitcoin';

function regimeFrom(standard: MonetaryStandard): MacroRegime {
    if (standard === 'bitcoin') return 'bitcoin';
    if (standard === 'transitional') return 'transitional';
    return 'fiat';
}

function tag(basis: string, body: string): string {
    return `${basis} — ${body}`;
}

const GLOBAL_GDP: Record<MacroRegime, string> = {
    fiat: tag(
        'Real',
        'Global output stock in constant-scale USD ($T). Compounds with real growth each quarter; headline inflation does not raise this line. Nominal fiat sizing (e.g. industry TAM) also uses cumulative inflation separately.'
    ),
    transitional: tag(
        'Real',
        'Same constant-scale USD output stock as under fiat. During the fiat–bitcoin transition, CPI can run hot without moving this series—compare to Inflation, not by adding inflation to growth.'
    ),
    bitcoin: tag(
        'Nominal (₿)',
        'Output valued in bitcoin. With fixed money supply, nominal GDP in ₿ can fall while real living standards rise (deflation from productivity). GDP = price × quantity: more output and lower prices can leave nominal ₿ GDP nearly flat.'
    )
};

const GDP_GROWTH: Record<MacroRegime, string> = {
    fiat: tag(
        'Real',
        'Annualized growth in goods and services produced. Applied quarterly to Global GDP ($T). Not nominal GDP growth (real + inflation); high inflation does not by itself steepen the $T chart.'
    ),
    transitional: tag(
        'Real',
        'Same real output growth rate as under fiat. Transitional inflation is priced separately and does not compound into Global GDP ($T).'
    ),
    bitcoin: tag(
        'Real',
        'Growth in the quantity of output—the meaningful rate under hard money. Nominal GDP in ₿ can still fall when deflation outpaces real expansion.'
    )
};

const INFLATION: Record<MacroRegime, string> = {
    fiat: tag(
        'Nominal',
        'Annual change in the price level (CPI-like). Erodes purchasing power and scales many nominal fiat flows; it does not directly increase Global GDP ($T).'
    ),
    transitional: tag(
        'Nominal',
        'Price-level change while fiat and bitcoin coexist. Can spike during confidence stress; still separate from the real Global GDP ($T) stock.'
    ),
    bitcoin: tag(
        'Nominal',
        'Shown as deflation: prices tend to fall as productivity rises under a fixed BTC supply. Qualitatively different from demand-collapse deflation—wages in ₿ may fall, but goods prices often fall faster.'
    )
};

const MEDIAN_HOME: Record<MacroRegime, string> = {
    fiat: tag(
        'Nominal',
        'Median home price in current dollars (real-estate index). Land and location dominate; structure costs fall with technology.'
    ),
    transitional: tag(
        'Nominal',
        'Median home price in current dollars during transition. Display may follow your currency mode; land scarcity still dominates the level.'
    ),
    bitcoin: tag(
        'Nominal (₿)',
        'Median home in bitcoin. Can fall with deflation while land retains scarcity value.'
    )
};

const REGIME_SPECIFIC: Partial<Record<MacroTooltipMetric, Record<MacroRegime, string>>> = {
    globalGdp: GLOBAL_GDP,
    gdpGrowthRate: GDP_GROWTH,
    inflation: INFLATION,
    medianHomePrice: MEDIAN_HOME
};

const SHARED: Record<MacroTooltipMetric, string> = {
    globalGdp: '',
    gdpGrowthRate: '',
    inflation: '',
    medianHomePrice: '',
    unemployment: tag(
        'Real',
        'Share of the labor force without work. Feeds growth and wage pressure. Under post-scarcity, very high unemployment can mean humans are not needed for production—leisure, not depression.'
    ),
    debtToGdp: tag(
        'Ratio',
        'Sovereign debt relative to the real Global GDP stock. High debt limits rate hikes (fiscal dominance) and raises inflation risk; under bitcoin standard debt is paid down, not rolled.'
    ),
    energyThroughput: tag(
        'Physical',
        'Global energy use (terawatts per day). Tracks real activity; often clearer than dollar GDP when energy and labor become abundant.'
    ),
    interestRate: tag(
        'Nominal',
        'Central policy rate (annual). Real borrowing cost also depends on inflation or, under bitcoin, BTC appreciation.'
    ),
    marketSentiment: tag(
        'Index',
        'Investor confidence 0–100. Drives asset prices and valuations; not a measure of physical output.'
    ),
    bitcoinAdoption: tag(
        'Share',
        'Percent of the economy on bitcoin rails. Higher adoption accelerates transition; does not by itself change real Global GDP ($T).'
    ),
    fiatConfidence: tag(
        'Index',
        'Public trust in fiat 0–100. Lower confidence raises transitional inflation pressure and bitcoin adoption.'
    ),
    monetaryStandard: tag(
        'Regime',
        'Fiat (expanding money), Transitional (mixed), or Bitcoin (hard money). Switches which series are nominal vs real and how inflation/deflation apply.'
    ),
    aiWorkforcePct: tag(
        'Share',
        'Percent of the global workforce that is AI. Raises productivity and caps unemployment-driven drag as humans become a smaller share.'
    ),
    aiProductivityGain: tag(
        'Model',
        'Macro multiplier for AI-driven efficiency (chart ×100). Feeds real GDP growth and tech progress; not a price index.'
    ),
    politicalStability: tag(
        'Index',
        'Institutional and social stability 0–100. Events and policy move it; low stability increases risk.'
    ),
    fearIndex: tag(
        'Index',
        'Market fear 0–100. High values increase risk-off behavior and affect correlations.'
    ),
    globalPopulation: tag(
        'Count',
        'Total humans worldwide. Drives labor supply and demand; biological count can fall after substrate-conflict events.'
    ),
    biologicalHumanPopulation: tag(
        'Count',
        'Biological humans only. Can decline after upload or conflict events while digital population grows.'
    ),
    digitalHumanPopulation: tag(
        'Count',
        'Uploaded digital humans. Can accelerate as upload tech and compute scale.'
    ),
    lifeExpectancy: tag(
        'Real',
        'Average expected lifespan in years. Biotech and healthcare milestones raise it.'
    ),
    globalAIPopulation: tag(
        'Count',
        'AI entities across all tiers. Reflects automation depth, not dollar output.'
    ),
    yearsElapsed: tag(
        'Time',
        'Game years since start. Unlocks tech bias and milestone-driven macro drift.'
    ),
    general:
        'Traditional metrics assumed scarce resources and expanding money. Under abundance, real output, nominal GDP in hard money, and unemployment can diverge sharply from lived prosperity.'
};

const BITCOIN_OVERRIDES: Partial<Record<MacroTooltipMetric, string>> = {
    unemployment: tag(
        'Real',
        'Share of the labor force without work. Under post-scarcity, very high unemployment can mean humans are not needed for production—leisure, not depression.'
    ),
    debtToGdp: tag(
        'Ratio',
        'Under bitcoin standard, governments cannot maintain debt; reserves pay down at transition, then surpluses over time. No new sovereign debt.'
    ),
    energyThroughput: tag(
        'Physical',
        'Often clearer than GDP post-scarcity: dollar GDP can fall from abundance while energy use still grows as power gets cheaper.'
    )
};

export function getMacroTooltip(metric: MacroTooltipMetric, monetaryStandard: MonetaryStandard): string {
    const regime = regimeFrom(monetaryStandard);
    const regimeSpecific = REGIME_SPECIFIC[metric];
    if (regimeSpecific) return regimeSpecific[regime];
    if (regime === 'bitcoin' && BITCOIN_OVERRIDES[metric]) return BITCOIN_OVERRIDES[metric]!;
    return SHARED[metric];
}
