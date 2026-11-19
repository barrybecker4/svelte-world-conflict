import type { Industry, MacroState } from '#lib/game/types.js';
import { INDUSTRIES, INDUSTRY_IDS, BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/index.js';
import { applyBitcoinStandardAmount } from '#lib/game/company/monetary/monetaryStandard.js';

const FINANCE_TAM_AT_FULL_BTC_STANDARD = 0.1;

/** Extra haircut on finance TAM once the economy is on a Bitcoin numeraire (intermediation shrinks). */
const POST_BITCOIN_STANDARD_FINANCE_TAM_MULT = 0.04;

function getFinanceTamMultiplier(bitcoinAdoption: number): number {
    return 1 - (bitcoinAdoption / 100) * (1 - FINANCE_TAM_AT_FULL_BTC_STANDARD);
}

function applyFinanceTamAdjustment(industry: Industry, tam: number, macro: MacroState): number {
    if (industry !== 'finance') {
        return tam;
    }

    let out = tam * getFinanceTamMultiplier(macro.bitcoinAdoption);
    if (macro.monetaryStandard === 'bitcoin') {
        out *= POST_BITCOIN_STANDARD_FINANCE_TAM_MULT;
    }
    return out;
}

/**
 * BTC-denominated global GDP for TAM. When `globalGdpBtc` is missing but the economy already
 * transitioned (persisted `btcPerDollarAtTransition`), derive BTC GDP from USD `globalGdp` so
 * native TAM stays consistent. Otherwise return 0 so callers keep the fiat-scale nominal TAM path
 * (matches pre-fix behavior when `globalGdpBtc` was never written).
 */
export function getEffectiveGlobalGdpBtc(macro: MacroState): number {
    const existing = macro.globalGdpBtc;
    if (existing != null && existing > 0 && Number.isFinite(existing)) {
        return existing;
    }
    if (macro.monetaryStandard !== 'bitcoin') return 0;
    const usdGdp = macro.globalGdp;
    const transition = macro.btcPerDollarAtTransition;
    if (
        usdGdp != null &&
        Number.isFinite(usdGdp) &&
        usdGdp > 0 &&
        transition != null &&
        transition > 0 &&
        Number.isFinite(transition)
    ) {
        return applyBitcoinStandardAmount(usdGdp, macro);
    }
    return 0;
}

function calculateBitcoinNativeRawTAM(
    industry: Industry,
    macro: MacroState,
    baseTAM: number,
    eventModifier: number
): number {
    const gdpBtc = getEffectiveGlobalGdpBtc(macro);
    if (gdpBtc <= 0) {
        return 0;
    }

    const totalBaseTAM = INDUSTRY_IDS.reduce((sum, id) => sum + INDUSTRIES[id].baseTAM, 0);
    const industryShare = totalBaseTAM > 0 ? baseTAM / totalBaseTAM : 0;
    const tamInBitcoin = industryShare * gdpBtc * eventModifier;
    return applyFinanceTamAdjustment(industry, tamInBitcoin, macro);
}

function getBitcoinIndustryTamScale(macro: MacroState): number {
    const gdpBtc = getEffectiveGlobalGdpBtc(macro);
    if (macro.monetaryStandard !== 'bitcoin' || gdpBtc <= 0) {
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

    return applyFinanceTamAdjustment(industry, tam, macro);
}

export function calculateCurrentTAM(industry: Industry, macro: MacroState): number {
    const baseTAM = INDUSTRIES[industry].baseTAM;
    const eventModifier = macro.industryTAMModifiers?.[industry] || 1;

    if (macro.monetaryStandard === 'bitcoin' && getEffectiveGlobalGdpBtc(macro) > 0) {
        const raw = calculateBitcoinNativeRawTAM(industry, macro, baseTAM, eventModifier);
        return raw * getBitcoinIndustryTamScale(macro);
    }

    return calculateNominalTAM(industry, macro, baseTAM, eventModifier);
}
