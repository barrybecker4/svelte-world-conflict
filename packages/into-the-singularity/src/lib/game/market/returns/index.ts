export {
    getStockBaselineInPriceUnits,
    applyDepressedStockNetDailyReturnFloor,
    applyBitcoinDepressedDailyReturnFloor,
    applyStockExpectedReturnFloor,
    getStockRecoveryDailyReturn,
    getEventReturnModifiers,
    getStructuralRegimeMultiplier,
    decayStructuralRegimeShifts,
    calculateExpectedReturn,
    type AssetConfig,
    STOCK_DEPRESSED_RECOVERY_REAL_FLOOR,
    STOCK_DEPRESSED_FLOOR_THRESHOLD,
    isTotalCollapse
} from '../assetReturns';
