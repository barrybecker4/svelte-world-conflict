import { describe, it, expect } from 'vitest';
import { DealValidator } from '../DealValidator';
import { minimalGameState, minimalCompany } from '../../ai/__tests__/aiTestHelpers';

describe('DealValidator', () => {
    describe('validateProposal', () => {
        it('returns "Company not found" when from or to company missing', () => {
            const state = minimalGameState();
            state.companies.set('only', minimalCompany({ id: 'only' }));
            expect(
                DealValidator.validateProposal(state, 'only', 'missing', 'acquisition', {
                    acquisitionPrice: 1_000_000,
                    stockVsCash: 0
                })
            ).toBe('Company not found');
            expect(
                DealValidator.validateProposal(state, 'missing', 'only', 'acquisition', {
                    acquisitionPrice: 1_000_000,
                    stockVsCash: 0
                })
            ).toBe('Company not found');
        });

        it('validates acquisition: price must be positive', () => {
            const state = minimalGameState();
            const acquirer = minimalCompany({ id: 'acquirer', cash: 1e9 });
            const target = minimalCompany({ id: 'target', status: 'active' });
            state.companies.set(acquirer.id, acquirer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, acquirer.id, target.id, 'acquisition', {
                    acquisitionPrice: 0,
                    stockVsCash: 0
                })
            ).toBe('Acquisition price must be positive');
        });

        it('validates acquisition: acquirer must have enough cash', () => {
            const state = minimalGameState();
            const acquirer = minimalCompany({ id: 'acquirer', cash: 100 });
            const target = minimalCompany({ id: 'target', status: 'active' });
            state.companies.set(acquirer.id, acquirer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, acquirer.id, target.id, 'acquisition', {
                    acquisitionPrice: 1_000_000,
                    stockVsCash: 0
                })
            ).toBe('Acquirer does not have enough cash');
        });

        it('validates acquisition: target must be active', () => {
            const state = minimalGameState();
            const acquirer = minimalCompany({ id: 'acquirer', cash: 1e9 });
            const target = minimalCompany({ id: 'target', status: 'acquired' });
            state.companies.set(acquirer.id, acquirer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, acquirer.id, target.id, 'acquisition', {
                    acquisitionPrice: 1_000_000,
                    stockVsCash: 0
                })
            ).toBe('Target company is not active');
        });

        it('returns null for valid acquisition', () => {
            const state = minimalGameState();
            const acquirer = minimalCompany({ id: 'acquirer', cash: 1e9 });
            const target = minimalCompany({ id: 'target', status: 'active' });
            state.companies.set(acquirer.id, acquirer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, acquirer.id, target.id, 'acquisition', {
                    acquisitionPrice: 500_000,
                    stockVsCash: 0
                })
            ).toBeNull();
        });

        it('validates stake_purchase: shares must be positive', () => {
            const state = minimalGameState();
            const buyer = minimalCompany({ id: 'buyer', cash: 1e9 });
            const target = minimalCompany({ id: 'target', status: 'active', sharesOutstanding: 1_000_000 });
            state.companies.set(buyer.id, buyer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, buyer.id, target.id, 'stake_purchase', {
                    sharesRequested: 0,
                    pricePerShare: 10
                })
            ).toBe('Shares requested must be positive');
        });

        it('validates stake_purchase: buyer must have enough cash', () => {
            const state = minimalGameState();
            const buyer = minimalCompany({ id: 'buyer', cash: 10 });
            const target = minimalCompany({ id: 'target', status: 'active', sharesOutstanding: 1_000_000, sharePrice: 100 });
            state.companies.set(buyer.id, buyer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, buyer.id, target.id, 'stake_purchase', {
                    sharesRequested: 100,
                    pricePerShare: 100
                })
            ).toBe('Buyer does not have enough cash');
        });

        it('returns null for valid stake_purchase', () => {
            const state = minimalGameState();
            const buyer = minimalCompany({ id: 'buyer', cash: 100_000 });
            const target = minimalCompany({ id: 'target', status: 'active', sharesOutstanding: 1_000_000, sharePrice: 100 });
            state.companies.set(buyer.id, buyer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, buyer.id, target.id, 'stake_purchase', {
                    sharesRequested: 100,
                    pricePerShare: 100
                })
            ).toBeNull();
        });
    });
});
