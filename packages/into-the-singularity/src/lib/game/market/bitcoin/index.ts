// Bitcoin market dynamics - public API

export { getBtcScarcityUtilizationPremium, calculateBitcoinReturnAdjustment } from './bitcoinReturns';
export { getHalvingCycleBoost, findLastHalvingYearAndIndex } from './returnHalving';
export { getLateFiatBitcoinHedgeRegimeWeight } from './lateFiatHedge';
export { getMaxGameBtcHoldings, getCompanyBtcUtilization } from './btcAllocableSupply';
export { getBitcoinAnnualVolatility, VOLATILITY_CLUSTER_DAYS } from './bitcoinVolatility';
export {
    getTotalBitcoinHeld,
    getBtcSupplyInfo,
    applyBtcScarcityPricing,
    applyLargeBtcTradeImpact,
    getBtcEffectiveBasePriceForBuy,
    computeBtcTradeImpact
} from './bitcoinTrading';
export { updateBitcoinAdoption, decayBtcCirculatingSupply } from './bitcoinAdoption';
