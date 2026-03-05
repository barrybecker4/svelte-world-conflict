// Bitcoin-related constants (supply, scarcity, trade impact)

/** Theoretical Bitcoin supply cap (21M). Mined gradually; some lost; after ~2028 lost ~= mined. */
export const BTC_MAX_SUPPLY = 21_000_000;

/** Available supply for game dynamics. Safe approximation: ~18.3M (accounts for unmined + lost). */
export const BTC_AVAILABLE_SUPPLY = 18_300_000;

/** Fraction of circulating supply held by external market (retail, institutions, hodlers).
 * Game companies compete for the remaining (1 - EXTERNAL_BTC_HOLDING_FRACTION).
 */
export const EXTERNAL_BTC_HOLDING_FRACTION = 0.9;

/** At Bitcoin standard transition: fraction of allocable supply (maxGameHoldings) treated as government reserve for one-time debt paydown. */
export const GOVERNMENT_BTC_RESERVE_FRACTION = 0.10;

/** At Bitcoin standard transition: max velocity (GDP/supply) for globalGdpBtc. Caps nominal GDP to allocableSupply * this so revenue stays within supply constraints. Typical velocity 10-30. */
export const GDP_VELOCITY_AT_BTC_TRANSITION = 20;

/** Max additional money velocity from AI workforce (sqrt of AI share). At 100% AI: base + 30 = 50. Non-linear so velocity stays bounded as AI workforce grows. */
export const GDP_VELOCITY_MAX_EXTRA_FROM_AI = 30;

/** When allocable supply gets scarce, price escalates. Base multiplier at utilization=1. */
export const BTC_SCARCITY_BASE_MULTIPLIER = 75;

/** Scarcity price exponent: multiplier = base * (totalHeld/maxGameHoldings)^exponent. Higher = price rises sooner as supply depletes. */
export const BTC_SCARCITY_EXPONENT = 4;

/** Utilization above which an extra critical multiplier applies (scarcity zone). Lower = scarcity dynamics kick in sooner. */
export const BTC_SCARCITY_CRITICAL_UTILIZATION = 0.25;

/** Order size as fraction of available supply above which order-size impact applies (e.g. 0.05 = 5%). Large orders face slippage even when supply is abundant. */
export const BTC_ORDER_SIZE_IMPACT_THRESHOLD = 0.05;

/** How strongly price rises with order-size ratio. Multiplier = 1 + this * excessOrderSizeRatio. */
export const BTC_ORDER_SIZE_IMPACT_STRENGTH = 3;

/** Extra price multiplier when utilization >= BTC_SCARCITY_CRITICAL_UTILIZATION. */
export const BTC_SCARCITY_CRITICAL_MULTIPLIER = 6;

/** Minimum quantity (coins) for a trade to have material impact on price. */
export const LARGE_BTC_TRADE_THRESHOLD = 1_000;

/** Price impact per each LARGE_BTC_TRADE_THRESHOLD-sized chunk. Applied when quantity >= threshold. */
export const BTC_TRADE_IMPACT_PER_THRESHOLD = 0.03;

/** Max price impact per single trade (cap at ±30%). */
export const BTC_MAX_TRADE_IMPACT = 0.30;

/** Fraction of trade impact applied before execution (0.5 = 50% pre-trade, 50% post-trade). Reduces manipulation. */
export const BTC_PRE_TRADE_IMPACT_FRACTION = 0.5;

/** Transaction fee rate on Bitcoin buy/sell (0.5%). Reduces frequent trading to manipulate price. */
export const BTC_TRADE_FEE_RATE = 0.005;

/** Liquidity floor: minimum BTC always available. Allows totalHeld to exceed maxGameHoldings by up to this. */
export const BTC_LIQUIDITY_FLOOR = 500;

/** Utilization above which price impact is boosted (0.3 = 30% of allocable supply held). */
export const BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD = 0.3;

/** When utilization > threshold, impact multiplied by 1 + (utilization - threshold) * this. */
export const BTC_UTILIZATION_IMPACT_BOOST_STRENGTH = 2;

/** Default initial Bitcoin price ($) for new games. */
export const DEFAULT_BITCOIN_PRICE = 80_000;

/** When allocable supply exhausted, minimum BTC per buy order (trickle at astronomical price). */
export const BTC_MIN_FILL_WHEN_EXHAUSTED = 1;

/** Minimum share price (BTC) below which we warn: 1 sat. Avoids spam when prices are small but healthy. */
export const MIN_SHARE_PRICE_BTC_WARNING = 1e-8;

/** Minimum share price (BTC) for bankruptcy floor: 0.01 sat. Below this = delisting. */
export const MIN_SHARE_PRICE_BTC_BANKRUPTCY = 1e-10;

/** Share price (as fraction of start-of-year baseline) below which we show the low-price warning. 0.4 = 40%; warning shown earlier than the 1% bankruptcy level. */
export const SHARE_PRICE_WARNING_BASELINE_RATIO = 0.4;
