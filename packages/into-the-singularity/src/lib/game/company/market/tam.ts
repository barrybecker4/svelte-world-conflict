import type { Industry, MacroState } from '$lib/game/types';
import { INDUSTRIES, INDUSTRY_IDS, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants';

const FINANCE_TAM_AT_FULL_BTC_STANDARD = 0.1;

function getFinanceTamMultiplier(bitcoinAdoption: number): number {
    return 1 - (bitcoinAdoption / 100) * (1 - FINANCE_TAM_AT_FULL_BTC_STANDARD);
}

function applyFinanceTamAdjustment(industry: Industry, tam: number, bitcoinAdoption: number): number {
    if (industry !== 'finance') {
        return tam;
    }

    return tam * getFinanceTamMultiplier(bitcoinAdoption);
}

function calculateBitcoinNativeRawTAM(
    industry: Industry,
    macro: MacroState,
    baseTAM: number,
    eventModifier: number
): number {
    const gdpBtc = macro.globalGdpBtc;
    if (gdpBtc == null || gdpBtc <= 0) {
        return 0;
    }

    const totalBaseTAM = INDUSTRY_IDS.reduce((sum, id) => sum + INDUSTRIES[id].baseTAM, 0);
    const industryShare = totalBaseTAM > 0 ? baseTAM / totalBaseTAM : 0;
    const tamInBitcoin = industryShare * gdpBtc * eventModifier;
    return applyFinanceTamAdjustment(industry, tamInBitcoin, macro.bitcoinAdoption);
}

function getBitcoinIndustryTamScale(macro: MacroState): number {
    const gdpBtc = macro.globalGdpBtc;
    if (macro.monetaryStandard !== 'bitcoin' || gdpBtc == null || gdpBtc <= 0) {
        return 1;
    }

    const rawSum = INDUSTRY_IDS.reduce((sum, id) => {
        const b = INDUSTRIES[id].baseTAM;
        const eventModifier = macro.industryTAMModifiers?.[id] ?? 1;
        return sum + calculateBitcoinNativeRawTAM(id, macro, b, eventModifier);
    }, 0);

    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const cap = Math.min(supply, gdpBtc);

    if (rawSum <= cap || rawSum <= 0) {
        return 1;
    }

    return cap / rawSum;
}

function calculateNominalTAM(industry: Industry, macro: MacroState, baseTAM: number, eventModifier: number): number {
    const cumulativeGrowth = Math.pow(1 + macro.gdpGrowthRate, macro.yearsElapsed);
    let tam = baseTAM * cumulativeGrowth * eventModifier;

    if (macro.monetaryStandard !== 'bitcoin') {
        tam *= 1 + macro.cumulativeInflation;
    }

    return applyFinanceTamAdjustment(industry, tam, macro.bitcoinAdoption);
}

export function calculateCurrentTAM(industry: Industry, macro: MacroState): number {
    const baseTAM = INDUSTRIES[industry].baseTAM;
    const eventModifier = macro.industryTAMModifiers?.[industry] || 1;

    if (macro.monetaryStandard === 'bitcoin' && (macro.globalGdpBtc ?? 0) > 0) {
        const raw = calculateBitcoinNativeRawTAM(industry, macro, baseTAM, eventModifier);
        return raw * getBitcoinIndustryTamScale(macro);
    }

    return calculateNominalTAM(industry, macro, baseTAM, eventModifier);
}
