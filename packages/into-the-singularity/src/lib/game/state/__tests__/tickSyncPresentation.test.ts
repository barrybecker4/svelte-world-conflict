import { describe, it, expect } from 'vitest';
import {
    buildCompanyFinancialSync,
    buildMacroTickSync,
    buildSimulationPresentation,
    collectEventLogIds,
    collectMacroHistoryDateKeys,
    diffNewEventLogEntries,
    diffNewMacroHistoryEntries,
    applyCompanyFinancialSyncToData,
    applyMacroTickSyncToData
} from '../tickSyncPresentation';
import { minimalGameState, minimalMacro, minimalCompany } from '#lib/game/fixtures/minimalGameStateFixture.js';
import type { GameEvent, GameStateData, PlayerRecord } from '#lib/game/types.js';
import { MAX_EVENT_LOG_SIZE } from '#lib/game/constants/gameConstants.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';

const humanPlayer: PlayerRecord = {
    playerId: 'p1',
    name: 'Human',
    isAI: false,
    companyId: 'c1',
    joinedAt: Date.now()
};

function makeEvent(id: string): GameEvent {
    return {
        id,
        type: 'world_event',
        title: id,
        description: id,
        timestamp: new Date('2030-01-01T00:00:00.000Z')
    };
}

describe('diffNewEventLogEntries', () => {
    it('returns only events whose ids were not in the previous set', () => {
        const prev = collectEventLogIds([makeEvent('a'), makeEvent('b')]);
        const next = [makeEvent('b'), makeEvent('c')];
        expect(diffNewEventLogEntries(next, prev).map(e => e.id)).toEqual(['c']);
    });

    it('still finds new events after the log is trimmed to MAX_EVENT_LOG_SIZE', () => {
        const state = minimalGameState();
        state.eventLog = Array.from({ length: MAX_EVENT_LOG_SIZE }, (_, i) => makeEvent(`old-${i}`));
        const prevIds = collectEventLogIds(state.eventLog);
        appendEvent(state, makeEvent('brand-new'));
        const deltas = diffNewEventLogEntries(state.eventLog, prevIds);
        expect(deltas.map(e => e.id)).toEqual(['brand-new']);
    });

    it('length-based slice would miss the new event after trim (documents the bug)', () => {
        const state = minimalGameState();
        state.eventLog = Array.from({ length: MAX_EVENT_LOG_SIZE }, (_, i) => makeEvent(`old-${i}`));
        const prevLen = state.eventLog.length;
        appendEvent(state, makeEvent('brand-new'));
        // Cap keeps length === MAX; slice(prevLen) is empty even though a new id was appended.
        expect(state.eventLog.length).toBe(MAX_EVENT_LOG_SIZE);
        expect(state.eventLog.slice(prevLen)).toEqual([]);
        expect(state.eventLog.at(-1)?.id).toBe('brand-new');
    });
});

describe('diffNewMacroHistoryEntries', () => {
    it('returns rows whose date keys were not previously seen', () => {
        const prev = collectMacroHistoryDateKeys([
            { date: new Date('2030-01-01'), indicators: {} as never }
        ]);
        const next = [
            { date: new Date('2030-01-01'), indicators: {} as never },
            { date: new Date('2030-01-08'), indicators: {} as never }
        ];
        expect(diffNewMacroHistoryEntries(next, prev).map(e => e.date)).toEqual([
            '2030-01-08T00:00:00.000Z'
        ]);
    });
});

describe('buildCompanyFinancialSync / buildMacroTickSync', () => {
    it('exports cash and net worth for each company', () => {
        const state = minimalGameState();
        state.companies.set(
            'c1',
            minimalCompany({ id: 'c1', founderId: 'p1', cash: 1_000_000, netWorth: 5_000_000 })
        );
        const sync = buildCompanyFinancialSync(state);
        expect(sync.c1?.cash).toBe(1_000_000);
        expect(sync.c1?.netWorth).toBe(5_000_000);
        expect(sync.c1?.founderId).toBe('p1');
    });

    it('exports fiatConfidence for policy macro gates', () => {
        const state = minimalGameState({ macro: minimalMacro({ fiatConfidence: 42 }) });
        expect(buildMacroTickSync(state)).toEqual({
            fiatConfidence: 42,
            monetaryStandard: state.macro.monetaryStandard
        });
    });
});

describe('buildSimulationPresentation', () => {
    it('includes companiesFinancials and macroSync on every tick presentation', () => {
        const state = minimalGameState({ macro: minimalMacro({ fiatConfidence: 40 }) });
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1', cash: 99 }));
        state.tickCount = 12;
        state.currentDate = new Date('2034-05-03T00:00:00.000Z');

        const pres = buildSimulationPresentation(
            state,
            [humanPlayer],
            new Set(),
            new Set(),
            1,
            false,
            false
        );

        expect(pres.companiesFinancials?.c1?.cash).toBe(99);
        expect(pres.macroSync?.fiatConfidence).toBe(40);
        expect(pres.tickCount).toBe(12);
        expect(pres.currentDate).toBe('2034-05-03T00:00:00.000Z');
    });
});

describe('applyCompanyFinancialSyncToData / applyMacroTickSyncToData', () => {
    it('patches wire companies without dropping unrelated fields', () => {
        const state = {
            companies: {
                c1: { id: 'c1', cash: 1, netWorth: 1, brandStrength: 0.5 }
            }
        } as unknown as GameStateData;

        applyCompanyFinancialSyncToData(state, {
            c1: {
                id: 'c1',
                name: 'Acme',
                founderId: 'p1',
                status: 'active',
                cash: 250,
                netWorth: 900,
                valuation: 800,
                sharePrice: 8,
                totalDebt: 0,
                valuationAtStartOfYear: 700,
                industry: 'ai_ml'
            }
        });

        const c1 = state.companies?.c1 as Record<string, unknown>;
        expect(c1.cash).toBe(250);
        expect(c1.netWorth).toBe(900);
        expect(c1.brandStrength).toBe(0.5);
    });

    it('updates fiatConfidence on wire macro', () => {
        const state = { macro: { fiatConfidence: 90 } } as unknown as GameStateData;
        applyMacroTickSyncToData(state, { fiatConfidence: 35, monetaryStandard: 'fiat' });
        expect(state.macro?.fiatConfidence).toBe(35);
        expect(state.macro?.monetaryStandard).toBe('fiat');
    });
});
