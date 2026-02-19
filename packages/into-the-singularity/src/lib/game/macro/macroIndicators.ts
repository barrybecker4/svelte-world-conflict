// Macro economic indicator update functions

import type { MacroState, GameState } from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import { updateCreditLine } from '$lib/game/market/loans';
import { BLACK_SWAN_EVENTS } from '../events/eventCatalog';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '../constants/gameConstants';

/**
 * Calculate the percentage of productive workforce that is AI
 * Returns a value between 0 and 1
 */
export function calculateAIWorkforcePercentage(macro: MacroState): number {
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    const aiTotal = aiPop?.total || 0;
    
    // Estimate AI productivity equivalent
    // Use aiProductivityGain as a proxy, or calculate based on AI population tiers
    // For simplicity, we'll use a productivity multiplier based on AI population
    // Higher AI population = higher productivity per AI unit
    const aiProductivityMultiplier = Math.min(2.0, 1.0 + (aiTotal / 1_000_000) * 0.1); // Cap at 2x
    const aiProductiveWorkforce = aiTotal * aiProductivityMultiplier;
    
    // Total productive workforce = human labor force + AI productive workforce
    const totalWorkforce = macro.laborForce + aiProductiveWorkforce;
    
    if (totalWorkforce === 0) {
        return 0;
    }
    
    const aiWorkforcePercentage = aiProductiveWorkforce / totalWorkforce;
    return Math.max(0, Math.min(1, aiWorkforcePercentage)); // Clamp between 0 and 1
}

/** Milestones that unlock higher GDP growth rate caps (singularity-era growth) */
const SINGULARITY_GROWTH_MILESTONES = ['proto_agi', 'agi', 'asi', 'energy_free', 'singularity'];

/**
 * Max allowed GDP growth rate (annual). Scales with AI workforce share and key tech milestones
 * so that 10% is normal mid-game and 50-100%+ is possible in the singularity era.
 */
export function getMaxGdpGrowthCap(macro: MacroState): number {
    const baseCap = 0.10; // 10%
    const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePct * 0.4; // up to 40% when workforce is 100% AI
    const singularityCount = SINGULARITY_GROWTH_MILESTONES.filter((id) =>
        macro.achievedMilestones.includes(id)
    ).length;
    const capFromMilestones = singularityCount * 0.12; // up to ~0.6 with all five
    return Math.min(1.0, baseCap + capFromAI + capFromMilestones);
}

/**
 * Max allowed unemployment rate. Scales with AI workforce share so that 50% is the cap
 * early game and up to 95% is possible when AI does most or all jobs (singularity era).
 */
export function getMaxUnemploymentCap(macro: MacroState): number {
    const baseCap = 0.50; // 50% when human workforce dominates
    const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePct * 0.45; // up to 45% when workforce is 100% AI -> max 95%
    return Math.min(1.0, baseCap + capFromAI);
}

/**
 * Update effective interest rate based on lagged history
 * Interest rate changes take 12-18 months to fully impact the economy
 */
export function updateEffectiveInterestRate(macro: MacroState): void {
    // Use weighted average of past rates with more weight on 12-18 month old rates
    // Keep last 18 months (540 days) of history
    const maxHistoryDays = 540;
    
    // Trim history if too long
    if (macro.interestRateHistory.length > maxHistoryDays) {
        macro.interestRateHistory = macro.interestRateHistory.slice(-maxHistoryDays);
    }
    
    if (macro.interestRateHistory.length === 0) {
        macro.effectiveInterestRate = macro.interestRate;
        return;
    }
    
    // Calculate weighted average with peak weight at 15 months (450 days)
    let totalWeight = 0;
    let weightedSum = 0;
    
    for (let i = 0; i < macro.interestRateHistory.length; i++) {
        const daysAgo = macro.interestRateHistory.length - i;
        // Weight peaks at 15 months (450 days), with bell curve shape
        const monthsAgo = daysAgo / 30;
        const distanceFromPeak = Math.abs(monthsAgo - 15);
        // Gaussian-like weight: higher weight for 12-18 month range
        const weight = Math.exp(-Math.pow(distanceFromPeak, 2) / 18); // Sigma ~ 4.2 months
        weightedSum += macro.interestRateHistory[i] * weight;
        totalWeight += weight;
    }
    
    macro.effectiveInterestRate = totalWeight > 0 ? weightedSum / totalWeight : macro.interestRate;
}

/**
 * Calculate aggregate household wealth from asset prices
 * Wealth is primarily from stocks, bonds, and real estate holdings
 * Used for wealth effect on consumption/GDP
 */
export function calculateAggregateWealth(macro: MacroState): number {
    // Estimate household holdings (simplified model):
    // - Stock holdings: assume 50% of stock market value is held by households
    // - Bond holdings: assume 30% of bond market value is held by households
    // - Real estate: assume 80% of real estate value is owner-occupied
    // - Gold and Bitcoin: assume 20% held by households (rest by institutions)
    
    const stockWealth = (macro.assetPrices.stockIndex || 0) * 0.5;
    const bondWealth = (macro.assetPrices.bondIndex || 0) * 0.3;
    const realEstateWealth = (macro.assetPrices.realEstate || 0) * 0.8;
    const goldWealth = (macro.assetPrices.gold || 0) * 0.2;
    const bitcoinWealth = (macro.assetPrices.bitcoin || 0) * 0.2;
    
    // Scale by a base multiplier to get realistic wealth levels
    // (asset prices are indices, not absolute values)
    const wealthMultiplier = 1_000_000; // Scale factor to convert indices to wealth
    return (stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth) * wealthMultiplier;
}

/**
 * Update GDP growth rate
 * Responds to effectiveInterestRate (lagged effect), unemployment (scaled by human workforce),
 * and wealth effect (asset price changes affecting consumption)
 */
export function updateGDPGrowth(macro: MacroState): void {
    // GDP growth influenced by:
    // - AI productivity gains (positive)
    // - Technology bias: milestones and game years (positive, more tech -> higher trend growth)
    // - Unemployment (negative, scaled by human workforce percentage)
    // - Interest rates (negative, using lagged effective rate)
    // - Wealth effect (positive when wealth increases, negative when wealth decreases)
    // - Base growth rate

    const baseGrowth = 0.025; // 2.5% base (increased for technological advancement bias)
    const aiBoost = macro.aiProductivityGain * 0.45; // AI workforce drives higher growth
    const techBiasFromMilestones = (macro.achievedMilestones?.length ?? 0) * 0.004; // 0.4% per milestone
    const techBiasFromYears = (macro.yearsElapsed ?? 0) * 0.0025; // 0.25% per game year
    const techBias = techBiasFromMilestones + techBiasFromYears;
    const maxGrowthCap = getMaxGdpGrowthCap(macro);
    const rawTechFloor = -0.05 + (macro.achievedMilestones?.length ?? 0) * 0.005 + (macro.yearsElapsed ?? 0) * 0.002;
    const minGrowthFloor = Math.max(-0.05, Math.min(0.01, rawTechFloor));

    // Unemployment impact scaled by human workforce percentage
    const humanWorkforcePct = 1 - calculateAIWorkforcePercentage(macro);
    const unemploymentPenalty = macro.unemploymentRate * -0.05 * humanWorkforcePct;
    // When AI is majority, human unemployment has minimal GDP impact
    
    // Interest rate impact (using lagged effective rate)
    const neutralRate = 0.03; // 3% neutral rate
    const rateImpact = -(macro.effectiveInterestRate - neutralRate) * 0.5;
    // Higher effective rates slow GDP growth (borrowing costs, reduced investment)
    // Note: AI productivity can partially offset rate impacts (AI doesn't need to borrow as much)

    // Wealth effect: changes in aggregate wealth affect consumption
    // Calculate current wealth
    const currentWealth = calculateAggregateWealth(macro);
    
    // Calculate wealth change rate (year-over-year equivalent)
    // Use previous wealth if available, otherwise assume no change
    if (macro.previousAggregateWealth > 0) {
        const wealthChange = (currentWealth - macro.previousAggregateWealth) / macro.previousAggregateWealth;
        // Annualize the change (assuming quarterly updates, so multiply by 4)
        macro.wealthChangeRate = wealthChange * 4;
    } else {
        // First calculation: initialize with no change
        macro.wealthChangeRate = 0;
    }
    
    // Wealth effect: 1% wealth increase → ~0.03% GDP increase (marginal propensity to consume from wealth ~3%)
    // This is a conservative estimate (empirical studies show 2-5% MPC from wealth)
    const wealthEffect = macro.wealthChangeRate * 0.03;
    
    // Update previous wealth for next calculation
    macro.previousAggregateWealth = currentWealth;
    macro.aggregateWealth = currentWealth;

    macro.gdpGrowthRate = Math.max(minGrowthFloor, Math.min(maxGrowthCap,
        baseGrowth + aiBoost + techBias + unemploymentPenalty + rateImpact + wealthEffect
    ));

    // Update global GDP (grows exponentially with tech advancement)
    const quarterlyFactor = 0.25; // One quarter of annual growth
    const techBoost = 1 + macro.aiProductivityGain * 0.5; // Up to 50% amplification from AI
    const milestoneBoost = 1 + macro.achievedMilestones.length * 0.01; // Step-change from fusion, AGI, etc.
    let effectiveQuarterlyGrowth = macro.gdpGrowthRate * quarterlyFactor * techBoost * milestoneBoost;
    // Exponential regime: level growth accelerates further after AGI/ASI
    if (macro.achievedMilestones.includes('asi')) {
        effectiveQuarterlyGrowth *= 1.2;
    } else if (macro.achievedMilestones.includes('agi')) {
        effectiveQuarterlyGrowth *= 1.1;
    }
    macro.globalGdp = (macro.globalGdp || 100_000_000_000_000) * (1 + effectiveQuarterlyGrowth);
}

/**
 * Update inflation rate
 * Updates monthly with small random changes
 * Includes wage pressure from low unemployment (scaled by human workforce percentage)
 */
export function updateInflation(macro: MacroState): void {
    if (macro.monetaryStandard === 'fiat') {
        // Fiat: 2-8% inflation, varies with economic conditions
        const baseInflation = 0.03; // 3%
        const growthAdjustment = macro.gdpGrowthRate * 0.2;
        
        // Wage pressure from low unemployment (scaled by human workforce percentage)
        // Low unemployment (< 4%) creates wage pressure that feeds into inflation
        const baseWagePressure = Math.max(0, (0.04 - macro.unemploymentRate) * 0.5);
        const humanWorkforcePct = 1 - calculateAIWorkforcePercentage(macro);
        const wagePressure = baseWagePressure * humanWorkforcePct;
        // As AI becomes majority of workforce, wage pressure diminishes (e.g., 80% AI → 20% wage pressure impact)
        const wagePressureComponent = wagePressure * 0.3;
        
        // Low fiat confidence raises inflation (loss of confidence in currency)
        const fiatConfidenceImpact =
            macro.fiatConfidence < 50 ? (50 - Math.max(0, macro.fiatConfidence)) * 0.001 : 0;

        // Add small random monthly fluctuation (-0.5% to +0.5%)
        const randomChange = (Math.random() - 0.5) * 0.01;
        macro.inflationRate = Math.max(0.02, Math.min(0.08,
            baseInflation + growthAdjustment + wagePressureComponent + fiatConfidenceImpact + randomChange
        ));
    } else if (macro.monetaryStandard === 'bitcoin') {
        // Bitcoin: 5-15% deflation (purchasing power gain)
        const baseDeflation = 0.10; // 10%
        const adoptionFactor = macro.bitcoinAdoption / 100;
        macro.btcDeflationRate = Math.max(0.05, Math.min(0.15,
            baseDeflation * (0.5 + adoptionFactor * 0.5)
        ));
        macro.inflationRate = -macro.btcDeflationRate; // Negative = deflation
    } else {
        // Transitional: mix of both
        macro.inflationRate = 0.01; // Low inflation
        macro.btcDeflationRate = 0.05;
    }
}

/**
 * Update interest rates
 * Uses Taylor Rule variant with dual mandate (inflation + unemployment)
 * Unemployment component is scaled by human workforce percentage
 */
export function updateInterestRates(macro: MacroState): void {
    if (macro.monetaryStandard === 'fiat') {
        // Taylor Rule variant: interestRate = inflationRate + 0.5 * (inflationRate - targetInflation) + 0.5 * (unemploymentRate - targetUnemployment) * humanWorkforceWeight + realRateTarget
        const targetInflation = 0.02; // 2% target
        const targetUnemployment = 0.04; // 4% target (NAIRU)
        const realRateTarget = 0.02; // 2% real rate target
        
        // Calculate human workforce percentage (inverse of AI workforce percentage)
        const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
        const humanWorkforceWeight = 1 - aiWorkforcePct;
        
        // Inflation component (always relevant)
        const inflationComponent = 0.5 * (macro.inflationRate - targetInflation);
        
        // Unemployment component (scaled by human workforce)
        const unemploymentComponent = 0.5 * (macro.unemploymentRate - targetUnemployment) * humanWorkforceWeight;
        
        // Calculate new rate with smoothing to prevent abrupt changes
        const targetRate = macro.inflationRate + inflationComponent + unemploymentComponent + realRateTarget;
        const smoothingFactor = 0.3; // Smooth 30% of the way to target each update
        macro.interestRate = macro.interestRate * (1 - smoothingFactor) + targetRate * smoothingFactor;
        
        // Clamp to reasonable bounds
        macro.interestRate = Math.max(0, Math.min(0.20, macro.interestRate)); // 0% to 20%
    } else if (macro.monetaryStandard === 'bitcoin') {
        // Under Bitcoin, rates must beat BTC appreciation
        macro.interestRate = macro.btcDeflationRate + 0.05; // 5% above BTC appreciation
    } else {
        // Transitional: moderate rates
        macro.interestRate = 0.06; // 6%
    }
}

/**
 * Update unemployment rate
 * Enhanced to better reflect GDP growth impact
 * Tracks unemployment history for trend detection
 */
export function updateUnemployment(macro: MacroState, gameState: GameState): void {
    // Unemployment influenced by:
    // - AI adoption (increases unemployment)
    // - Economic growth (decreases unemployment, stronger impact for strong growth)
    // - Base rate

    const baseUnemployment = 0.05; // 5%
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    const aiImpact = (aiPop?.total || 0) / 1_000_000 * 0.001; // AI displaces jobs
    
    // Enhanced growth impact: strong GDP growth (> 3%) reduces unemployment more aggressively
    // Weak GDP growth (< 1%) increases unemployment
    let growthImpact = 0;
    if (macro.gdpGrowthRate > 0.03) {
        growthImpact = -macro.gdpGrowthRate * 3; // Strong growth creates many jobs
    } else if (macro.gdpGrowthRate < 0.01) {
        growthImpact = -macro.gdpGrowthRate * 1.5; // Weak growth creates fewer jobs
    } else {
        growthImpact = -macro.gdpGrowthRate * 2; // Normal growth impact
    }

    // Store previous rate before updating
    macro.previousUnemploymentRate = macro.unemploymentRate;
    
    macro.unemploymentRate = Math.min(1, Math.max(0.02, Math.min(getMaxUnemploymentCap(macro),
        baseUnemployment + aiImpact + growthImpact
    )));
    
    // Track unemployment history (last 6 months = 180 days)
    macro.unemploymentHistory.push(macro.unemploymentRate);
    const maxHistoryDays = 180;
    if (macro.unemploymentHistory.length > maxHistoryDays) {
        macro.unemploymentHistory = macro.unemploymentHistory.slice(-maxHistoryDays);
    }
}

/**
 * Update expectations for inflation and interest rates
 * Calculates forward-looking expectations as moving average of recent trends
 */
export function updateExpectations(macro: MacroState): void {
    // Use recent history to calculate expectations
    // For inflation: moving average of last 3 months of inflation rates
    // For interest rates: moving average of last 3 months of interest rates
    
    // Simple approach: use current values with trend adjustment
    // In a more sophisticated model, we'd track history arrays
    
    // Expected inflation: current inflation adjusted by recent trend
    // If inflation is rising, expect it to continue rising (momentum)
    const inflationMomentum = macro.inflationRate > 0.03 ? 0.002 : -0.001;
    macro.expectedInflation = Math.max(0, Math.min(0.15,
        macro.inflationRate + inflationMomentum
    ));
    
    // Expected interest rate: current rate adjusted by inflation expectations and unemployment
    // Markets price in future rate changes based on expected inflation and unemployment
    const targetInflation = 0.02;
    const targetUnemployment = 0.04;
    const humanWorkforcePct = 1 - calculateAIWorkforcePercentage(macro);
    const expectedRateAdjustment = 
        0.5 * (macro.expectedInflation - targetInflation) +
        0.5 * (macro.unemploymentRate - targetUnemployment) * humanWorkforcePct;
    macro.expectedInterestRate = Math.max(0, Math.min(0.20,
        macro.interestRate + expectedRateAdjustment
    ));
}

/**
 * Update market sentiment
 * Updates daily with small random changes (0-3%)
 * Enhanced to include interest rate expectations and unemployment trends
 * Market sentiment can override fundamentals for extended periods (momentum/persistence)
 */
export function updateMarketSentiment(macro: MacroState): void {
    // Sentiment follows GDP growth and fear index
    const baseSentiment = 0.5; // Neutral
    const growthImpact = macro.gdpGrowthRate * 10; // Positive growth = positive sentiment
    // fearIndex is 0-100 scale, normalize to 0-1
    const normalizedFear = macro.fearIndex / 100;
    const fearImpact = -normalizedFear * 0.5; // Fear = negative sentiment
    
    // Interest rate expectations: expected cuts = positive, expected hikes = negative
    const rateExpectationImpact = (macro.expectedInterestRate - macro.interestRate) * -5;
    // If expected rate < current rate (cuts coming), sentiment positive
    
    // Unemployment trends: improving = positive, worsening = negative
    // For now, use current unemployment (lower = better sentiment)
    const unemploymentImpact = -(macro.unemploymentRate - 0.05) * 2;
    
    // Calculate fundamental-based sentiment
    const fundamentalSentiment = baseSentiment + growthImpact + fearImpact + rateExpectationImpact + unemploymentImpact;
    
    // Market sentiment can override fundamentals for extended periods
    // Add momentum/persistence: current sentiment influences next sentiment (65% weight)
    // Only 30% weight to fundamentals, allowing sentiment to diverge from fundamentals
    // Add 5% mean reversion to prevent getting stuck at extremes
    const momentumWeight = 0.65;
    const fundamentalWeight = 0.30;
    const meanReversionWeight = 0.05;
    const neutralSentiment = 0.5;
    
    // Mean reversion: pull toward neutral (0.5) when far from it
    // Stronger reversion when further from neutral
    const distanceFromNeutral = Math.abs(macro.marketSentiment - neutralSentiment);
    const meanReversionForce = (neutralSentiment - macro.marketSentiment) * distanceFromNeutral * 2;
    
    // Add daily random fluctuation (0-3% = 0 to 0.03)
    const randomChange = (Math.random() - 0.5) * 0.06; // -3% to +3%
    
    const newSentiment = 
        macro.marketSentiment * momentumWeight + 
        fundamentalSentiment * fundamentalWeight + 
        meanReversionForce * meanReversionWeight +
        randomChange;
    
    macro.marketSentiment = Math.max(0, Math.min(1, newSentiment));
}

/** Annual decay rate for BTC circulating supply (lost keys, etc.) */
const BTC_SUPPLY_DECAY_RATE = 0.005; // 0.5% per year

/**
 * Decay circulating BTC supply to model lost coins
 * Call annually from macroEconomy
 */
export function decayBtcCirculatingSupply(macro: MacroState): void {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    macro.btcCirculatingSupply = Math.max(10_000_000, supply * (1 - BTC_SUPPLY_DECAY_RATE));
}

const BTC_ADOPTION_UTILIZATION_THRESHOLD = 0.25;
const BTC_ADOPTION_UTILIZATION_DAILY_K = 0.02;

/**
 * Update Bitcoin adoption
 * Slowly increases with a slight upward bias; minor random daily variation.
 * Tied to game actions: corporate BTC holdings (utilization) boost adoption (corporate adoption drives mainstream).
 */
export function updateBitcoinAdoption(macro: MacroState, gameState: GameState): void {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const utilization = maxGameHoldings > 0
        ? Math.min(1, (macro.companyBtcHoldings ?? 0) / maxGameHoldings)
        : 0;

    const baseMonthlyGrowth = 0.001 / 30;
    let growthMultiplier = 1.0;
    if (macro.fiatConfidence < 50) {
        growthMultiplier *= 2;
    }
    if (macro.activeEvents && macro.activeEvents.length > 0) {
        growthMultiplier *= 1.5;
    }

    let dailyGrowth = baseMonthlyGrowth * growthMultiplier;
    if (utilization > BTC_ADOPTION_UTILIZATION_THRESHOLD) {
        dailyGrowth += BTC_ADOPTION_UTILIZATION_DAILY_K * (utilization - BTC_ADOPTION_UTILIZATION_THRESHOLD);
    }

    const randomDelta = (Math.random() - 0.4) * 0.015;
    macro.bitcoinAdoption = Math.max(
        0,
        Math.min(100, macro.bitcoinAdoption + dailyGrowth + randomDelta)
    );
}

/**
 * Update fiat confidence
 * Roughly inversely correlated with bitcoin adoption, but loose correlation with fluctuations
 * Also incorporates active event effects that modify fiat confidence
 */
export function updateFiatConfidence(macro: MacroState, gameState?: GameState): void {
    // Base inverse correlation: as bitcoin adoption increases, fiat confidence decreases
    const inverseCorrelation = 100 - (macro.bitcoinAdoption * 0.5); // Loose correlation (0.5x)
    
    // Add macro factor fluctuations (random walk)
    const randomFluctuation = (Math.random() - 0.5) * 10; // -5 to +5 points
    
    // Also influenced by inflation and economic stability
    const inflationImpact = macro.monetaryStandard === 'fiat' 
        ? (macro.inflationRate - 0.03) * -100 // High inflation reduces confidence
        : 0;
    
    // Calculate base fiat confidence
    let baseFiatConfidence = inverseCorrelation + randomFluctuation + inflationImpact;
    
    // Apply active event effects that modify fiat confidence
    // Events apply their effects when triggered, and those effects should persist
    // while the event is active. We need to re-apply them here since updateFiatConfidence
    // recalculates from scratch each day.
    if (gameState) {
        const currentDate = gameState.currentDate;
        for (const activeEvent of macro.activeEvents) {
            // Skip expired events
            if (activeEvent.endDate && activeEvent.endDate <= currentDate) continue;
            
            // Look up the event definition to get its effects
            const eventDef = BLACK_SWAN_EVENTS.find(e => e.id === activeEvent.id);
            if (!eventDef) continue;
            
            // Apply fiat confidence effects from this event
            for (const effect of eventDef.primaryEffects) {
                if (effect.type === 'fiat_confidence_change') {
                    baseFiatConfidence += effect.absolute || 0;
                }
            }
            
            // Also check applied secondary effects
            for (const effect of activeEvent.appliedEffects) {
                if (effect.type === 'fiat_confidence_change') {
                    baseFiatConfidence += effect.absolute || 0;
                }
            }
        }
    }
    
    macro.fiatConfidence = Math.max(0, Math.min(100, baseFiatConfidence));
}

/**
 * Check for monetary standard transitions
 */
export function checkMonetaryStandardTransition(macro: MacroState, gameState: GameState): void {
    const oldStandard = macro.monetaryStandard;

    if (macro.bitcoinAdoption > 60 && macro.fiatConfidence < 40) {
        macro.monetaryStandard = 'bitcoin';
    } else if (macro.bitcoinAdoption > 30 || macro.fiatConfidence < 60) {
        macro.monetaryStandard = 'transitional';
    } else {
        macro.monetaryStandard = 'fiat';
    }

    // Reset years on BTC standard if transitioning to it
    if (oldStandard !== 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        macro.yearsOnBtcStandard = 0;
    }

    // Update credit lines for all companies when standard changes
    if (oldStandard !== macro.monetaryStandard) {
        for (const company of gameState.companies.values()) {
            if (company.status === 'active') {
                updateCreditLine(company, macro);
            }
        }
    }
}
