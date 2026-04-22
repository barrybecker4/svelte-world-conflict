import { isHardMaximalist, type AIDecisionContext } from '../../shared/context';
import {
    BITCOIN_ADOPTION_SIGNIFICANT_PCT,
    MEDIUM_BITCOIN_ADOPTION_THRESHOLD,
    STOCK_BUY_SENTIMENT_THRESHOLD
} from './investmentConstants';
import { addBuyOrder, type InvestmentState } from './capacity';

export function appendEasyInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    const { macro } = context;
    const bitcoinMultiplier = context.profile?.bitcoinFractionMultiplier ?? 1;
    const altMultiplier = context.profile?.altAssetFractionMultiplier ?? 1;
    if (macro.bitcoinAdoption > BITCOIN_ADOPTION_SIGNIFICANT_PCT) {
        const bitcoinFraction = useStrongBitcoinFractions
            ? 0.08 + 0.08 * adoptionPercent
            : 0.03 + 0.04 * adoptionPercent;
        addBuyOrder(context, state, 'bitcoin', bitcoinFraction * bitcoinMultiplier, macro.assetPrices.bitcoin, true);
    }

    if (canOnlyBuyBitcoin) return;

    addBuyOrder(
        context,
        state,
        'stock_index',
        0.08 * altMultiplier,
        macro.assetPrices.stockIndex,
        macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD
    );
}

export function appendMediumInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    const { macro } = context;
    const bitcoinMultiplier = context.profile?.bitcoinFractionMultiplier ?? 1;
    const altMultiplier = context.profile?.altAssetFractionMultiplier ?? 1;
    if (macro.bitcoinAdoption > MEDIUM_BITCOIN_ADOPTION_THRESHOLD) {
        const bitcoinFraction = useStrongBitcoinFractions
            ? 0.12 + 0.12 * adoptionPercent
            : 0.06 + 0.06 * adoptionPercent;
        addBuyOrder(context, state, 'bitcoin', bitcoinFraction * bitcoinMultiplier, macro.assetPrices.bitcoin, true);
    }

    if (!canOnlyBuyBitcoin) {
        addBuyOrder(
            context,
            state,
            'stock_index',
            0.06 * altMultiplier,
            macro.assetPrices.stockIndex,
            macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD
        );
        addBuyOrder(context, state, 'gold', 0.03 * altMultiplier, macro.assetPrices.gold, macro.inflationRate > 0.05);
        addBuyOrder(
            context,
            state,
            'bond_index',
            0.02 * altMultiplier,
            macro.assetPrices.bondIndex,
            macro.monetaryStandard !== 'bitcoin'
        );
        addBuyOrder(
            context,
            state,
            'real_estate',
            0.03 * altMultiplier,
            macro.assetPrices.realEstate,
            macro.inflationRate > 0.04
        );
    }
}

export function appendHardInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    const { macro } = context;
    const bitcoinMultiplier = context.profile?.bitcoinFractionMultiplier ?? 1;
    const altMultiplier = context.profile?.altAssetFractionMultiplier ?? 1;
    let bitcoinFraction = useStrongBitcoinFractions
        ? 0.42 + 0.28 * adoptionPercent * adoptionPercent
        : 0.36 + 0.22 * adoptionPercent * adoptionPercent;
    if (context.stance === 'maximalist') {
        bitcoinFraction *= isHardMaximalist(context) ? 1.18 : 1.08;
    }
    addBuyOrder(context, state, 'bitcoin', bitcoinFraction * bitcoinMultiplier, macro.assetPrices.bitcoin, true);

    if (canOnlyBuyBitcoin) return;

    const stockFrac = (isHardMaximalist(context) ? 0.025 : 0.04) * altMultiplier;
    const altFrac = (isHardMaximalist(context) ? 0.012 : 0.02) * altMultiplier;
    addBuyOrder(
        context,
        state,
        'stock_index',
        stockFrac,
        macro.assetPrices.stockIndex,
        macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD
    );
    addBuyOrder(context, state, 'gold', altFrac, macro.assetPrices.gold, macro.inflationRate > 0.05);
    addBuyOrder(context, state, 'real_estate', altFrac, macro.assetPrices.realEstate, macro.inflationRate > 0.04);
}

export function appendDifficultyInvestmentOrders(
    investmentProfile: 'easy' | 'medium' | 'hard',
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    if (investmentProfile === 'easy') {
        appendEasyInvestmentOrders(context, state, canOnlyBuyBitcoin, useStrongBitcoinFractions, adoptionPercent);
        return;
    }

    if (investmentProfile === 'medium') {
        appendMediumInvestmentOrders(context, state, canOnlyBuyBitcoin, useStrongBitcoinFractions, adoptionPercent);
        return;
    }

    appendHardInvestmentOrders(context, state, canOnlyBuyBitcoin, useStrongBitcoinFractions, adoptionPercent);
}
