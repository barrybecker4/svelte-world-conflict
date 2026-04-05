import { describe, it, expect } from 'vitest';
import { DealValidator } from '../DealValidator';
import { minimalGameState, minimalCompany, minimalMacro } from '../../ai/__tests__/aiTestHelpers';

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

        it('validates acquisition: stock consideration requires positive acquirer share price', () => {
            const state = minimalGameState();
            const acquirer = minimalCompany({ id: 'acquirer', cash: 1e9, sharePrice: 0 });
            const target = minimalCompany({ id: 'target', status: 'active' });
            state.companies.set(acquirer.id, acquirer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, acquirer.id, target.id, 'acquisition', {
                    acquisitionPrice: 500_000,
                    stockVsCash: 0.5
                })
            ).toBe('Acquirer must have a positive share price for stock consideration');
        });

        it('validates trade: rejects asset items', () => {
            const state = minimalGameState();
            state.macro = minimalMacro();
            const from = minimalCompany({ id: 'from', cash: 1e9 });
            const to = minimalCompany({ id: 'to', cash: 1e9 });
            state.companies.set(from.id, from);
            state.companies.set(to.id, to);
            expect(
                DealValidator.validateProposal(state, from.id, to.id, 'trade', {
                    offering: [{ type: 'asset', amount: 1 }]
                })
            ).toBe('Asset trades are not supported');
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
            const target = minimalCompany({
                id: 'target',
                status: 'active',
                sharesOutstanding: 1_000_000,
                sharePrice: 100
            });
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
            const target = minimalCompany({
                id: 'target',
                status: 'active',
                sharesOutstanding: 1_000_000,
                sharePrice: 100
            });
            state.companies.set(buyer.id, buyer);
            state.companies.set(target.id, target);
            expect(
                DealValidator.validateProposal(state, buyer.id, target.id, 'stake_purchase', {
                    sharesRequested: 100,
                    pricePerShare: 100
                })
            ).toBeNull();
        });

        it('validates cross_license contributions for both companies', () => {
            const state = minimalGameState();
            const initiator = minimalCompany({
                id: 'initiator',
                cash: 100,
                techState: {
                    ...minimalCompany({ id: 'template' }).techState,
                    unlockedMilestones: ['agi'],
                    unlockedPatents: []
                }
            });
            const recipient = minimalCompany({
                id: 'recipient',
                cash: 80,
                techState: {
                    ...minimalCompany({ id: 'template-2' }).techState,
                    unlockedMilestones: ['agi'],
                    unlockedPatents: []
                }
            });

            state.companies.set(initiator.id, initiator);
            state.companies.set(recipient.id, recipient);

            expect(
                DealValidator.validateProposal(state, initiator.id, recipient.id, 'cross_license', {
                    licensesFromInitiator: ['agi'],
                    licensesFromRecipient: ['agi'],
                    crossLicenseFeeFromInitiator: 120
                })
            ).toBe('You do not have enough cash for your fee contribution');

            expect(
                DealValidator.validateProposal(state, initiator.id, recipient.id, 'cross_license', {
                    licensesFromInitiator: ['agi'],
                    licensesFromRecipient: ['agi'],
                    crossLicenseFeeFromRecipient: 120
                })
            ).toBe('Recipient does not have enough cash for their fee contribution');
        });

        it('accepts a valid cross_license with both contributions', () => {
            const state = minimalGameState();
            const initiator = minimalCompany({
                id: 'initiator',
                cash: 200,
                techState: {
                    ...minimalCompany({ id: 'template-3' }).techState,
                    unlockedMilestones: ['agi'],
                    unlockedPatents: []
                }
            });
            const recipient = minimalCompany({
                id: 'recipient',
                cash: 200,
                techState: {
                    ...minimalCompany({ id: 'template-4' }).techState,
                    unlockedMilestones: ['agi'],
                    unlockedPatents: []
                }
            });

            state.companies.set(initiator.id, initiator);
            state.companies.set(recipient.id, recipient);

            expect(
                DealValidator.validateProposal(state, initiator.id, recipient.id, 'cross_license', {
                    licensesFromInitiator: ['agi'],
                    licensesFromRecipient: ['agi'],
                    crossLicenseFeeFromInitiator: 50,
                    crossLicenseFeeFromRecipient: 25
                })
            ).toBeNull();
        });
    });
});
