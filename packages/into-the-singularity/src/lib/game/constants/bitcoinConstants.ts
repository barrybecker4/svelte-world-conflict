// Bitcoin-related constants (supply, scarcity, trade impact)

/** Available supply for game dynamics. Safe approximation: ~18.3M (accounts for unmined + lost). */
export const BTC_AVAILABLE_SUPPLY = 18_300_000;

/** Fraction of circulating supply held by external market (retail, institutions, hodlers).
 * Game companies compete for the remaining (1 - EXTERNAL_BTC_HOLDING_FRACTION).
 */
export const EXTERNAL_BTC_HOLDING_FRACTION = 0.9;

/** At Bitcoin standard transition: fraction of allocable supply (maxGameHoldings) treated as government reserve for one-time debt paydown. */
export const GOVERNMENT_BTC_RESERVE_FRACTION = 0.18;

/** At Bitcoin standard transition: max velocity (GDP/supply) for globalGdpBtc. Capped at 1 so all valuations are in actual BTC and never exceed the 21M supply limit. */
export const GDP_VELOCITY_AT_BTC_TRANSITION = 1;

/** Max additional money velocity from AI workforce (sqrt of AI share). Set to 0 so nominal GDP in BTC never exceeds allocable supply (no BTC-equivalent flows above supply). */
export const GDP_VELOCITY_MAX_EXTRA_FROM_AI = 0;

/**
 * Daily sanity (`clampBitcoinStandardPortfolioNotional`): max mark-to-market portfolio notional
 * (indices + other companies' stock) per firm, as a multiple of `btcCirculatingSupply`.
 * Kept small (few× supply) so net worth cannot imply hundreds of millions of BTC from index/stake marks
 * while still allowing large in-game portfolios vs literal coin pools.
 */
export const BTC_PORTFOLIO_NOTIONAL_CAP_SUPPLY_MULT = 5;

/**
 * Hard ceiling on reported net worth per company (cash + valuation + portfolio − debt).
 * Slightly above the sum of per-field caps (allocable cash + supply valuation + portfolio cap).
 */
export const BTC_NET_WORTH_MAX_SUPPLY_MULT = 7;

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

/**
 * Sub-threshold BTC buy: execution VWAP above this multiple of spot is not used to nudge spot (multi-coin only).
 * Single-coin fills at 5×+ spot still update spot to the execution price (trickle / squeeze).
 */
export const BTC_SMALL_BUY_VWAP_SYNC_MAX_RATIO = 100;

/**
 * Sub-threshold multi-coin buy: spot may rise to min(VWAP, spot × this) so scarcity execution does not re-anchor the whole market.
 */
export const BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT = 5;

/** Price impact per each LARGE_BTC_TRADE_THRESHOLD-sized chunk. Applied when quantity >= threshold. */
export const BTC_TRADE_IMPACT_PER_THRESHOLD = 0.03;

/** Max price impact per single trade (cap at ±30%). */
export const BTC_MAX_TRADE_IMPACT = 0.3;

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

/** Minimum Bitcoin adoption (%). Prevents death spiral: logistic dA/dt = k*A*(1-A/L) is zero at A=0. */
export const BITCOIN_ADOPTION_FLOOR = 0.4;

/** Default initial Bitcoin price ($) for new games when live fetch fails. */
export const DEFAULT_BITCOIN_PRICE = 48_000;

/** When allocable supply exhausted, minimum BTC per buy order (trickle at astronomical price). */
export const BTC_MIN_FILL_WHEN_EXHAUSTED = 1;

/** Max BTC per execution slice within one buy order; later slices see updated scarcity / spot. */
export const BTC_BUY_EXECUTION_BATCH_BTC = 3_000;

/** Stop batched buy loop when remaining fee-adjusted budget falls below this (dollars). */
export const BTC_BUY_SLICE_BUDGET_EPSILON = 0.01;

/** Multiplier on spot when capping per-slice dollar budget (room for scarcity markup vs batch size). */
export const BTC_BUY_SLICE_BUDGET_HEADROOM = 32;

/** Daily multiplicative decay on flow premium (fiat/transitional). ~0.99925 half-life ~930 days. */
export const BTC_FLOW_PREMIUM_DECAY_DAILY = 0.99925;

/** Clamp absolute value of annual flow premium (fraction per year). */
export const BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL = 0.28;

/** Add to flow premium: buy impact * this * post fraction (annual). */
export const BTC_FLOW_PREMIUM_BUY_FROM_IMPACT = 0.52;

/** Subtract from flow premium: sell impact * this * post fraction (annual). */
export const BTC_FLOW_PREMIUM_SELL_FROM_IMPACT = 0.62;

/** Minimum share price (BTC) below which we warn: 1 sat. Avoids spam when prices are small but healthy. */
export const MIN_SHARE_PRICE_BTC_WARNING = 1e-8;

/** Minimum share price (BTC) for bankruptcy floor: 0.01 sat. Below this = delisting. */
export const MIN_SHARE_PRICE_BTC_BANKRUPTCY = 1e-10;

/** Share price (as fraction of start-of-year baseline) below which we show the low-price warning. 0.4 = 40%; warning shown earlier than the 1% bankruptcy level. */
export const SHARE_PRICE_WARNING_BASELINE_RATIO = 0.4;
