import { describe, it, expect } from 'vitest';
import type { GameState, Company, MacroState } from '#lib/game/types.js';
import {
    isSharePriceInDangerZone,
    shouldEmitSharePriceWarningCrossing,
    getSharePriceWarningDescription,
    tryEmitCrossingWarning,
    wouldCompanyEmitSharePriceWarning,
    appendSummarySharePriceWarning,
    getLastSharePriceWarningTimestampMs,
    isSharePriceWarningOnCooldown,
    isWithinPostBitcoinStandardSharePriceWarningGrace,
    SHARE_PRICE_WARNING_COOLDOWN_MS
} from '../loop/sharePriceWarnings';

describe('sharePriceWarnings', () => {
    describe('isWithinPostBitcoinStandardSharePriceWarningGrace', () => {
        const transition = new Date('2030-01-01');

        it('returns false when not on Bitcoin standard', () => {
            const macro = { monetaryStandard: 'fiat' } as MacroState;
            expect(isWithinPostBitcoinStandardSharePriceWarningGrace(macro, new Date('2030-02-01'))).toBe(false);
        });

        it('returns false when transition date is missing', () => {
            const macro = { monetaryStandard: 'bitcoin' } as MacroState;
            expect(isWithinPostBitcoinStandardSharePriceWarningGrace(macro, new Date('2030-02-01'))).toBe(false);
        });

        it('returns true from transition day through day 89 after transition', () => {
            const macro = {
                monetaryStandard: 'bitcoin',
                bitcoinStandardTransitionDate: transition
            } as MacroState;
            expect(isWithinPostBitcoinStandardSharePriceWarningGrace(macro, new Date(transition))).toBe(true);
            const day89 = new Date(transition);
            day89.setDate(day89.getDate() + 89);
            expect(isWithinPostBitcoinStandardSharePriceWarningGrace(macro, day89)).toBe(true);
        });

        it('returns false starting day 90 after transition', () => {
            const macro = {
                monetaryStandard: 'bitcoin',
                bitcoinStandardTransitionDate: transition
            } as MacroState;
            const MS_PER_DAY = 86400000;
            const day90 = new Date(transition.getTime() + 90 * MS_PER_DAY);
            expect(isWithinPostBitcoinStandardSharePriceWarningGrace(macro, day90)).toBe(false);
        });

        it('returns false before transition date', () => {
            const macro = {
                monetaryStandard: 'bitcoin',
                bitcoinStandardTransitionDate: transition
            } as MacroState;
            const before = new Date(transition);
            before.setDate(before.getDate() - 1);
            expect(isWithinPostBitcoinStandardSharePriceWarningGrace(macro, before)).toBe(false);
        });
    });

    describe('isSharePriceInDangerZone', () => {
        it('returns true when fiat share price below 1', () => {
            expect(isSharePriceInDangerZone(0.5, 10, false)).toBe(true);
            expect(isSharePriceInDangerZone(1, 10, false)).toBe(false);
        });
        it('returns true when BTC share price below baseline ratio (40%)', () => {
            const baseline = 100;
            expect(isSharePriceInDangerZone(39, baseline, true)).toBe(true);
            expect(isSharePriceInDangerZone(40, baseline, true)).toBe(false);
            expect(isSharePriceInDangerZone(0, baseline, true)).toBe(true);
        });
        it('returns false when baseline is 0 under Bitcoin standard', () => {
            expect(isSharePriceInDangerZone(1, 0, true)).toBe(false);
        });
    });

    describe('shouldEmitSharePriceWarningCrossing', () => {
        it('returns true when fiat crosses below 1', () => {
            expect(shouldEmitSharePriceWarningCrossing(1.5, 0.98, 10, false)).toBe(true);
            expect(shouldEmitSharePriceWarningCrossing(0.5, 0.4, 10, false)).toBe(false);
        });
        it('returns true when BTC crosses below baseline ratio (40%)', () => {
            const baseline = 100;
            expect(shouldEmitSharePriceWarningCrossing(50, 39, baseline, true)).toBe(true);
            expect(shouldEmitSharePriceWarningCrossing(39, 38, baseline, true)).toBe(false);
        });
    });

    describe('getSharePriceWarningDescription', () => {
        it('includes company name and share price for fiat', () => {
            const desc = getSharePriceWarningDescription('Acme', 0.5, false);
            expect(desc).toContain('Acme');
            expect(desc).toContain('$0.5000');
            expect(desc).toContain('Prolonged lows');
        });
        it('includes company name and BTC share price for Bitcoin standard', () => {
            const desc = getSharePriceWarningDescription('Acme', 0.00001, true);
            expect(desc).toContain('Acme');
            expect(desc).toContain('0.000010 BTC/share');
            expect(desc).toContain('deflation-adjusted reference');
        });
    });

    it('SHARE_PRICE_WARNING_COOLDOWN_MS is 180 days in ms', () => {
        const oneEightyDaysMs = 180 * 24 * 60 * 60 * 1000;
        expect(SHARE_PRICE_WARNING_COOLDOWN_MS).toBe(oneEightyDaysMs);
    });

    describe('getLastSharePriceWarningTimestampMs', () => {
        it('returns null when no share_price_warning events', () => {
            expect(getLastSharePriceWarningTimestampMs([])).toBe(null);
            expect(
                getLastSharePriceWarningTimestampMs([{ type: 'company_bankrupt', timestamp: new Date() } as never])
            ).toBe(null);
        });
        it('returns timestamp of most recent share_price_warning', () => {
            const old = new Date('2030-01-01');
            const recent = new Date('2030-06-01');
            const log = [
                { type: 'share_price_warning', timestamp: old } as never,
                { type: 'share_price_warning', timestamp: recent } as never
            ];
            expect(getLastSharePriceWarningTimestampMs(log)).toBe(recent.getTime());
        });
    });

    describe('isSharePriceWarningOnCooldown', () => {
        it('returns false when no previous warning', () => {
            expect(isSharePriceWarningOnCooldown([], Date.now())).toBe(false);
        });
        it('returns true when last warning within 6 months', () => {
            const now = new Date('2030-12-01');
            const twoMonthsAgo = new Date('2030-10-01');
            const log = [{ type: 'share_price_warning', timestamp: twoMonthsAgo } as never];
            expect(isSharePriceWarningOnCooldown(log, now.getTime())).toBe(true);
        });
        it('returns false when last warning more than 6 months ago', () => {
            const now = new Date('2030-12-01');
            const sevenMonthsAgo = new Date('2030-05-01');
            const log = [{ type: 'share_price_warning', timestamp: sevenMonthsAgo } as never];
            expect(isSharePriceWarningOnCooldown(log, now.getTime())).toBe(false);
        });
    });

    describe('tryEmitCrossingWarning cooldown', () => {
        it('does not emit when company was already warned within cooldown window', () => {
            const state = {
                eventLog: [],
                currentDate: new Date('2030-04-17')
            } as unknown as GameState;
            const company = {
                id: 'c1',
                name: 'Acme',
                status: 'active'
            } as Company;
            const baseline = 100;
            const previousPrice = 50;
            const sharePrice = 39;
            const nowMs = state.currentDate.getTime();
            const lastWarnedByCompany = new Map<string, number>();
            lastWarnedByCompany.set(company.id, nowMs - 1000);

            tryEmitCrossingWarning(
                state,
                company,
                100,
                previousPrice,
                sharePrice,
                baseline,
                true,
                nowMs,
                lastWarnedByCompany
            );

            expect(state.eventLog.length).toBe(0);
        });
    });

    describe('wouldCompanyEmitSharePriceWarning', () => {
        const activeCompany = { id: 'c1', name: 'Acme', status: 'active' } as Company;
        const tickCount = 100;
        const baseline = 100;
        const nowMs = new Date('2030-04-17').getTime();
        const lastWarnedEmpty = new Map<string, number>();

        it('returns true when crossing below 40% and cooldown expired', () => {
            expect(
                wouldCompanyEmitSharePriceWarning(
                    activeCompany,
                    tickCount,
                    50,
                    50,
                    39,
                    baseline,
                    true,
                    nowMs,
                    lastWarnedEmpty
                )
            ).toBe(true);
        });

        it('returns true when in danger at start of day and cooldown expired', () => {
            expect(
                wouldCompanyEmitSharePriceWarning(
                    activeCompany,
                    tickCount,
                    39,
                    39,
                    38,
                    baseline,
                    true,
                    nowMs,
                    lastWarnedEmpty
                )
            ).toBe(true);
        });

        it('returns false when cooldown not expired', () => {
            const lastWarnedRecent = new Map<string, number>();
            lastWarnedRecent.set(activeCompany.id, nowMs - 1000);
            expect(
                wouldCompanyEmitSharePriceWarning(
                    activeCompany,
                    tickCount,
                    39,
                    50,
                    39,
                    baseline,
                    true,
                    nowMs,
                    lastWarnedRecent
                )
            ).toBe(false);
        });

        it('returns false when tickCount below grace period', () => {
            expect(
                wouldCompanyEmitSharePriceWarning(activeCompany, 1, 39, 50, 39, baseline, true, nowMs, lastWarnedEmpty)
            ).toBe(false);
        });
    });

    describe('appendSummarySharePriceWarning', () => {
        it('appends one event with no companyId and description containing company names', () => {
            const state = {
                eventLog: [],
                currentDate: new Date('2030-04-17'),
                macro: { monetaryStandard: 'bitcoin' } as MacroState
            } as unknown as GameState;
            const companies = [
                { id: 'c1', name: 'Cosmos' } as Company,
                { id: 'c2', name: 'Solaris' } as Company,
                { id: 'c3', name: 'Nebula' } as Company
            ];

            appendSummarySharePriceWarning(state, companies);

            expect(state.eventLog.length).toBe(1);
            const event = state.eventLog[0];
            expect(event.type).toBe('share_price_warning');
            expect(event.companyId).toBeUndefined();
            expect(event.companyName).toBeUndefined();
            expect(event.description).toContain('Cosmos');
            expect(event.description).toContain('Solaris');
            expect(event.description).toContain('Nebula');
            expect(event.description).toContain('40%');
        });

        it('does nothing when companies array is empty', () => {
            const state = {
                eventLog: [],
                currentDate: new Date()
            } as unknown as GameState;
            appendSummarySharePriceWarning(state, []);
            expect(state.eventLog.length).toBe(0);
        });
    });
});
