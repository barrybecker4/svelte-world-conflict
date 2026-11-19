import type { MacroHistorySnapshot } from '#lib/game/types.js';
import { DEFAULT_GLOBAL_GDP_USD } from '../macroConstants';

interface SnapshotSum {
    gdpGrowthRate: number;
    globalGdp: number;
    globalGdpBtc: number;
    energyThroughputTwPerDay: number;
    medianHomePriceBtc: number;
    inflationRate: number;
    unemploymentRate: number;
    interestRate: number;
    debtToGdp: number;
    marketSentiment: number;
    bitcoinAdoption: number;
    fiatConfidence: number;
    btcDeflationRate: number;
    aiWorkforcePercentage: number;
    aiProductivityGain: number;
    assetPrices: {
        stockIndex: number;
        bondIndex: number;
        gold: number;
        bitcoin: number;
        realEstate: number;
    };
}

function createInitialSum(): SnapshotSum {
    return {
        gdpGrowthRate: 0,
        globalGdp: 0,
        globalGdpBtc: 0,
        energyThroughputTwPerDay: 0,
        medianHomePriceBtc: 0,
        inflationRate: 0,
        unemploymentRate: 0,
        interestRate: 0,
        debtToGdp: 0,
        marketSentiment: 0,
        bitcoinAdoption: 0,
        fiatConfidence: 0,
        btcDeflationRate: 0,
        aiWorkforcePercentage: 0,
        aiProductivityGain: 0,
        assetPrices: {
            stockIndex: 0,
            bondIndex: 0,
            gold: 0,
            bitcoin: 0,
            realEstate: 0
        }
    };
}

function addAssetPrices(sum: SnapshotSum, snapshot: MacroHistorySnapshot): SnapshotSum['assetPrices'] {
    const assetPrices = snapshot.assetPrices;
    return {
        stockIndex: sum.assetPrices.stockIndex + (assetPrices?.stockIndex ?? 0),
        bondIndex: sum.assetPrices.bondIndex + (assetPrices?.bondIndex ?? 0),
        gold: sum.assetPrices.gold + (assetPrices?.gold ?? 0),
        bitcoin: sum.assetPrices.bitcoin + (assetPrices?.bitcoin ?? 0),
        realEstate: sum.assetPrices.realEstate + (assetPrices?.realEstate ?? 0)
    };
}

function addSnapshotToSum(sum: SnapshotSum, snapshot: MacroHistorySnapshot): SnapshotSum {
    return {
        gdpGrowthRate: sum.gdpGrowthRate + snapshot.gdpGrowthRate,
        globalGdp: sum.globalGdp + (snapshot.globalGdp ?? DEFAULT_GLOBAL_GDP_USD),
        globalGdpBtc: sum.globalGdpBtc + (snapshot.globalGdpBtc ?? 0),
        energyThroughputTwPerDay: sum.energyThroughputTwPerDay + (snapshot.energyThroughputTwPerDay ?? 0),
        medianHomePriceBtc: sum.medianHomePriceBtc + (snapshot.medianHomePriceBtc ?? 0),
        inflationRate: sum.inflationRate + snapshot.inflationRate,
        unemploymentRate: sum.unemploymentRate + snapshot.unemploymentRate,
        interestRate: sum.interestRate + snapshot.interestRate,
        debtToGdp: sum.debtToGdp + (snapshot.debtToGdp ?? 0),
        marketSentiment: sum.marketSentiment + snapshot.marketSentiment,
        bitcoinAdoption: sum.bitcoinAdoption + snapshot.bitcoinAdoption,
        fiatConfidence: sum.fiatConfidence + snapshot.fiatConfidence,
        btcDeflationRate: sum.btcDeflationRate + snapshot.btcDeflationRate,
        aiWorkforcePercentage: sum.aiWorkforcePercentage + (snapshot.aiWorkforcePercentage ?? 0),
        aiProductivityGain: sum.aiProductivityGain + (snapshot.aiProductivityGain ?? 0),
        assetPrices: addAssetPrices(sum, snapshot)
    };
}

/** Averages flow fields; globalGdp, assetPrices, and companySharePrices use the last snapshot (not the mean). */
function buildAveragedSnapshot(
    sum: SnapshotSum,
    count: number,
    lastSnapshot: MacroHistorySnapshot
): MacroHistorySnapshot {
    return {
        gdpGrowthRate: sum.gdpGrowthRate / count,
        globalGdp: lastSnapshot.globalGdp ?? DEFAULT_GLOBAL_GDP_USD,
        globalGdpBtc: lastSnapshot.globalGdpBtc,
        energyThroughputTwPerDay: lastSnapshot.energyThroughputTwPerDay,
        medianHomePriceBtc: lastSnapshot.medianHomePriceBtc,
        inflationRate: sum.inflationRate / count,
        unemploymentRate: sum.unemploymentRate / count,
        interestRate: sum.interestRate / count,
        debtToGdp: sum.debtToGdp / count,
        marketSentiment: sum.marketSentiment / count,
        bitcoinAdoption: sum.bitcoinAdoption / count,
        fiatConfidence: sum.fiatConfidence / count,
        btcDeflationRate: sum.btcDeflationRate / count,
        aiWorkforcePercentage: sum.aiWorkforcePercentage / count,
        aiProductivityGain: sum.aiProductivityGain / count,
        assetPrices: {
            stockIndex: lastSnapshot.assetPrices?.stockIndex ?? 0,
            bondIndex: lastSnapshot.assetPrices?.bondIndex ?? 0,
            gold: lastSnapshot.assetPrices?.gold ?? 0,
            bitcoin: lastSnapshot.assetPrices?.bitcoin ?? 0,
            realEstate: lastSnapshot.assetPrices?.realEstate ?? 0
        },
        companySharePrices: lastSnapshot.companySharePrices ?? {}
    };
}

export function averageIndicatorSnapshots(snapshots: MacroHistorySnapshot[]): MacroHistorySnapshot {
    if (snapshots.length === 0) {
        throw new Error('Cannot average empty snapshots array');
    }

    const sum = snapshots.reduce(addSnapshotToSum, createInitialSum());
    return buildAveragedSnapshot(sum, snapshots.length, snapshots[snapshots.length - 1]);
}
