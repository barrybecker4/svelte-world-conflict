import type { MacroState } from '../../types';
import {
    ENERGY_THROUGHPUT_BASELINE_TW_PER_DAY,
    MEDIAN_HOME_BTC_INITIAL,
    MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX
} from '../../constants/gameConstants';

const QUARTERLY_FACTOR = 0.25;
/** Base quarterly growth in energy throughput (before milestones). */
const ENERGY_BASE_GROWTH_PER_QUARTER = 0.008;
/** Extra growth multiplier from fusion/space milestones (e.g. 2 = double the growth rate per stack). */
const ENERGY_MILESTONE_GROWTH_BOOST = 0.25;
/** Energy milestones that boost energy throughput growth. */
const ENERGY_MILESTONES = [
    'fusion_net_gain',
    'fusion_1_percent',
    'fusion_10_percent',
    'fusion_40_percent',
    'energy_free'
];
const SPACE_MILESTONES = ['mars_landing', 'moon_base', 'asteroid_mining', 'mars_colony'];
/** Land scarcity floor: median home in BTC cannot go below this fraction of initial. */
const MEDIAN_HOME_BTC_FLOOR_RATIO = 0.05;

function countEnergyMilestones(macro: MacroState): number {
    const achieved = macro.achievedMilestones ?? [];
    return ENERGY_MILESTONES.filter(id => achieved.includes(id)).length;
}

function countSpaceMilestones(macro: MacroState): number {
    const achieved = macro.achievedMilestones ?? [];
    return SPACE_MILESTONES.filter(id => achieved.includes(id)).length;
}

export function updateEnergyThroughput(macro: MacroState): void {
    const current = macro.energyThroughputTwPerDay ?? ENERGY_THROUGHPUT_BASELINE_TW_PER_DAY;
    const energyCount = countEnergyMilestones(macro);
    const spaceCount = countSpaceMilestones(macro);
    const milestoneGrowthBoost = 1 + (energyCount + spaceCount * 2) * ENERGY_MILESTONE_GROWTH_BOOST;
    const growthFromGdp = macro.gdpGrowthRate * QUARTERLY_FACTOR * 0.5;
    const quarterlyGrowth = (ENERGY_BASE_GROWTH_PER_QUARTER + growthFromGdp) * milestoneGrowthBoost;
    macro.energyThroughputTwPerDay = current * (1 + quarterlyGrowth);
}

export function updateMedianHomePriceBtc(macro: MacroState): void {
    const standard = macro.monetaryStandard;
    const floorBtc = MEDIAN_HOME_BTC_INITIAL * MEDIAN_HOME_BTC_FLOOR_RATIO;

    if (standard !== 'bitcoin') {
        /** Keep parity with fiat median home USD / spot BTC so YoY-in-BTC matches on-screen ₿ toggle. */
        const btcPrice = macro.assetPrices?.bitcoin ?? 1;
        const realEstate = macro.assetPrices?.realEstate ?? 400;
        const medianHomeUsd = realEstate * MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX;
        macro.medianHomePriceBtc = btcPrice > 0 ? medianHomeUsd / btcPrice : MEDIAN_HOME_BTC_INITIAL;
        return;
    }

    const current = macro.medianHomePriceBtc ?? MEDIAN_HOME_BTC_INITIAL;
    const deflationQuarterly = (macro.btcDeflationRate ?? 0) * QUARTERLY_FACTOR;
    const landScarcityDampen = 0.3;
    const newPrice = current * (1 - deflationQuarterly * (1 - landScarcityDampen));
    macro.medianHomePriceBtc = Math.max(floorBtc, newPrice);
}
