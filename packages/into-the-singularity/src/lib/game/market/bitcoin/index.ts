// Bitcoin market dynamics - public API

export {
    getBtcScarcityUtilizationPremium,
    getHalvingCycleBoost,
    calculateBitcoinReturnAdjustment
} from './bitcoinReturns';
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
