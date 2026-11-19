import { describe, it, expect } from 'vitest';
import { updateStockBubbleState, applyStockBubbleEffects } from '../stockBubble';
import type { MacroState } from '#lib/game/types.js';

const STOCK_MOMENTUM_DAYS = 90;

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        stockIndexHistory: undefined,
        bubbleRiskIndex: 0,
        postBurstRecoveryDays: 0,
        marketSentiment: 0.5,
        gdpGrowthRate: 0.02,
        initialStockIndex: 5000,
        cumulativeInflation: 0,
        activeEvents: [],
        ...overrides
    } as MacroState;
}

describe('stockBubble - updateStockBubbleState', () => {
    it('caps history length at 90', () => {
        const macro = makeMacro();
        for (let i = 0; i < 100; i++) {
            updateStockBubbleState(macro, 5000 + i);
        }
        expect(macro.stockIndexHistory?.length).toBe(STOCK_MOMENTUM_DAYS);
    });

    it('bubbleRiskIndex is 0 when history length is below 90', () => {
        const macro = makeMacro();
        for (let i = 0; i < 50; i++) {
            updateStockBubbleState(macro, 5000 + i * 10);
        }
        expect(macro.bubbleRiskIndex).toBe(0);
    });

    it('bubbleRiskIndex can be positive when history has 90 points', () => {
        const macro = makeMacro();
        for (let i = 0; i < STOCK_MOMENTUM_DAYS; i++) {
            updateStockBubbleState(macro, 4000 + i * 20);
        }
        expect(macro.stockIndexHistory?.length).toBe(STOCK_MOMENTUM_DAYS);
        expect(macro.bubbleRiskIndex).toBeGreaterThanOrEqual(0);
        expect(macro.bubbleRiskIndex).toBeLessThanOrEqual(1);
    });

    it('decrements postBurstRecoveryDays when positive', () => {
        const macro = makeMacro({ postBurstRecoveryDays: 5 });
        updateStockBubbleState(macro, 5000);
        expect(macro.postBurstRecoveryDays).toBe(4);
    });
});

describe('stockBubble - applyStockBubbleEffects', () => {
    it('amplifies positive daily return when bubbleRisk > 0.7', () => {
        const macro = makeMacro({
            bubbleRiskIndex: 0.8,
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: []
        });
        const dailyReturn = 0.001;
        const saved = Math.random;
        Math.random = () => 1;
        try {
            const result = applyStockBubbleEffects(dailyReturn, macro, 6000);
            expect(result.dailyReturn).toBeGreaterThan(dailyReturn);
            expect(result.burstMultiplier).toBe(1);
        } finally {
            Math.random = saved;
        }
    });

    it('returns burstMultiplier 1 when no burst occurs', () => {
        const macro = makeMacro({ bubbleRiskIndex: 0.5 });
        const saved = Math.random;
        Math.random = () => 1;
        try {
            const result = applyStockBubbleEffects(0.001, macro, 5000);
            expect(result.burstMultiplier).toBe(1);
        } finally {
            Math.random = saved;
        }
    });
});
