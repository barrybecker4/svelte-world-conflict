import { describe, it, expect } from 'vitest';
import { getPolicyScenarioResolution } from '../policyScenarios';
import type { PolicyQuestion } from '#lib/game/types/policy.js';

function q(overrides: Partial<PolicyQuestion> = {}): PolicyQuestion {
    return {
        id: 'q',
        milestoneId: 'm',
        questionText: '?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [],
        effectsNo: [],
        ...overrides
    };
}

describe('getPolicyScenarioResolution', () => {
    it('returns player_vote when no scenarioAxes', () => {
        expect(getPolicyScenarioResolution('pro-crypto', q())).toEqual({ kind: 'player_vote' });
    });

    it('single-axis pro-crypto uses cryptoPro branch', () => {
        expect(getPolicyScenarioResolution('pro-crypto', q({ scenarioAxes: { cryptoPro: 'no' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'no'
        });
    });

    it('single-axis anti-crypto inverts cryptoPro', () => {
        expect(getPolicyScenarioResolution('anti-crypto', q({ scenarioAxes: { cryptoPro: 'no' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'yes'
        });
    });

    it('fast-tech uses techPro branch', () => {
        expect(getPolicyScenarioResolution('fast-tech', q({ scenarioAxes: { techPro: 'yes' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'yes'
        });
    });

    it('slow-tech inverts techPro', () => {
        expect(getPolicyScenarioResolution('slow-tech', q({ scenarioAxes: { techPro: 'yes' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'no'
        });
    });

    it('combo fast-tech-anti-crypto uses base_probability when crypto and tech disagree', () => {
        const question = q({
            scenarioAxes: { cryptoPro: 'yes', techPro: 'yes' }
        });
        // anti-crypto -> no, fast-tech -> yes → conflict
        expect(getPolicyScenarioResolution('fast-tech-anti-crypto', question)).toEqual({ kind: 'base_probability' });
    });

    it('combo fast-tech-anti-crypto is deterministic when implied outcomes agree', () => {
        expect(
            getPolicyScenarioResolution(
                'fast-tech-anti-crypto',
                q({ scenarioAxes: { cryptoPro: 'no', techPro: 'yes' } })
            )
        ).toEqual({ kind: 'deterministic', outcome: 'yes' });
    });

    it('combo slow-tech-pro-crypto uses base_probability when axes disagree', () => {
        const question = q({
            scenarioAxes: { cryptoPro: 'no', techPro: 'no' }
        });
        // pro-crypto -> no, slow-tech -> yes → conflict
        expect(getPolicyScenarioResolution('slow-tech-pro-crypto', question)).toEqual({ kind: 'base_probability' });
    });

    it('combo fast-tech-pro-crypto uses base_probability when crypto and tech disagree', () => {
        const question = q({
            scenarioAxes: { cryptoPro: 'yes', techPro: 'no' }
        });
        expect(getPolicyScenarioResolution('fast-tech-pro-crypto', question)).toEqual({ kind: 'base_probability' });
    });

    it('combo fast-tech-pro-crypto is deterministic when implied outcomes agree', () => {
        expect(
            getPolicyScenarioResolution(
                'fast-tech-pro-crypto',
                q({ scenarioAxes: { cryptoPro: 'yes', techPro: 'yes' } })
            )
        ).toEqual({ kind: 'deterministic', outcome: 'yes' });
    });

    it('combo slow-tech-anti-crypto is deterministic when inverted axes agree', () => {
        const question = q({
            scenarioAxes: { cryptoPro: 'yes', techPro: 'yes' }
        });
        // anti-crypto -> no, slow-tech -> no → both no
        expect(getPolicyScenarioResolution('slow-tech-anti-crypto', question)).toEqual({
            kind: 'deterministic',
            outcome: 'no'
        });
    });

    it('combo slow-tech-anti-crypto uses base_probability when inverted axes disagree', () => {
        const question = q({
            scenarioAxes: { cryptoPro: 'yes', techPro: 'no' }
        });
        // anti-crypto -> no, slow-tech -> yes → conflict
        expect(getPolicyScenarioResolution('slow-tech-anti-crypto', question)).toEqual({ kind: 'base_probability' });
    });

    it('hybrid-anchor follows hybridAnchorOutcome when set', () => {
        expect(
            getPolicyScenarioResolution('hybrid-anchor', q({ scenarioAxes: { hybridAnchorOutcome: 'no' } }))
        ).toEqual({ kind: 'deterministic', outcome: 'no' });
    });

    it('full-btc-schedule inverts hybridAnchorOutcome when set', () => {
        expect(
            getPolicyScenarioResolution('full-btc-schedule', q({ scenarioAxes: { hybridAnchorOutcome: 'no' } }))
        ).toEqual({ kind: 'deterministic', outcome: 'yes' });
    });

    it('hybrid-anchor falls through to player_vote when only crypto axis is present', () => {
        expect(getPolicyScenarioResolution('hybrid-anchor', q({ scenarioAxes: { cryptoPro: 'yes' } }))).toEqual({
            kind: 'player_vote'
        });
    });

    it('combo uses single axis when only one hint is present', () => {
        expect(getPolicyScenarioResolution('fast-tech-anti-crypto', q({ scenarioAxes: { cryptoPro: 'no' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'yes'
        });
        expect(getPolicyScenarioResolution('fast-tech-anti-crypto', q({ scenarioAxes: { techPro: 'no' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'no'
        });
        expect(getPolicyScenarioResolution('fast-tech-pro-crypto', q({ scenarioAxes: { cryptoPro: 'no' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'no'
        });
        expect(getPolicyScenarioResolution('slow-tech-anti-crypto', q({ scenarioAxes: { cryptoPro: 'no' } }))).toEqual({
            kind: 'deterministic',
            outcome: 'yes'
        });
    });
});
