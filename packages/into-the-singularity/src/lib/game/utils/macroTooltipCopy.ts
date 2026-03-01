import type { MonetaryStandard } from '../types/core';

export type MacroTooltipMetric =
    | 'globalGdp'
    | 'gdpGrowthRate'
    | 'inflation'
    | 'unemployment'
    | 'debtToGdp'
    | 'energyThroughput'
    | 'medianHomePrice'
    | 'general';

const TOOLTIPS_FIAT: Record<MacroTooltipMetric, string> = {
    globalGdp:
        'Total global economic output in USD. Grows exponentially with technological advancement (AI, fusion, etc.).',
    gdpGrowthRate:
        'The annual growth rate of the global Gross Domestic Product. Higher GDP growth indicates a stronger economy and can boost company revenues.',
    inflation:
        'The rate at which prices increase. Inflation erodes purchasing power, making money less valuable over time.',
    unemployment:
        'The percentage of the workforce that is unemployed. High unemployment can reduce consumer spending and economic growth.',
    debtToGdp:
        'Global debt relative to GDP. High debt limits ability to raise interest rates (fiscal dominance) and increases inflation risk. Most nations exceed 100%.',
    energyThroughput:
        'Global energy use in terawatts per day. A better growth metric than GDP when scarcity is abolished; grows with fusion and space development.',
    medianHomePrice:
        'Median home price. Under Bitcoin standard shown in BTC; land remains scarce so the value is dominated by location.',
    general:
        'Traditional economic metrics were designed for a world of scarce resources and expanding money. If scarcity is largely abolished by fusion, AI, and robotics, those metrics can become misleading.'
};

const TOOLTIPS_BITCOIN: Record<MacroTooltipMetric, string> = {
    globalGdp:
        'Total global economic output in BTC. Under a fixed money supply, nominal GDP in BTC can fall over time even as real living standards rise—as in the 19th century gold standard. GDP = Price × Quantity: when productivity doubles and prices halve, nominal GDP barely moves.',
    gdpGrowthRate:
        "Rate at which the quantity of goods and services produced is growing. Under Bitcoin standard this is the meaningful growth rate; nominal GDP in BTC may fall despite strong real growth.",
    inflation:
        "Under Bitcoin standard, deflation is supply-side—driven by abundance and productivity gains. Your wages in BTC terms may fall, but so does the cost of what you buy, and faster. This is qualitatively different from demand-collapse deflation (e.g. Great Depression).",
    unemployment:
        "Under post-scarcity, very high unemployment can mean humans are not needed for production—leisure, not depression. Traditional metrics scream crisis when the reality may be abundance.",
    debtToGdp:
        "Under Bitcoin standard, governments cannot maintain debt; expenditure requires taxation. Debt is paid down from reserves at transition and then over time. No new sovereign debt.",
    energyThroughput:
        "A better growth metric than GDP when scarcity is abolished. GDP measures spending; when energy and labor are abundant, GDP can approach zero from abundance, not poverty. Energy throughput tracks what remains scarce and valuable—our use of energy grows even as it becomes cheaper.",
    medianHomePrice:
        "Land and location remain genuinely scarce. The structure on the land becomes cheap with technology; the cost is dominated by land. In BTC terms the median home price can fall over time with deflation but land retains value.",
    general:
        "Traditional economic metrics were designed for a world of scarce resources and expanding money. If scarcity is largely abolished by fusion, AI, and robotics, those metrics can become misleading—GDP may fall, unemployment may soar—while lived prosperity rises. What retains value: location, attention and time, and energy."
};

export function getMacroTooltip(metric: MacroTooltipMetric, monetaryStandard: MonetaryStandard): string {
    return monetaryStandard === 'bitcoin' ? TOOLTIPS_BITCOIN[metric] : TOOLTIPS_FIAT[metric];
}
