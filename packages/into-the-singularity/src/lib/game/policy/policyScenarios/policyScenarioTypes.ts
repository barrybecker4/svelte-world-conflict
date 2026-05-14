import type { PolicyQuestion } from '../../types/policy';

/** Preset policy worlds; omit or undefined = players vote on all policy questions as today. */
export type PolicyScenarioId =
    | 'pro-crypto'
    | 'anti-crypto'
    | 'fast-tech'
    | 'slow-tech'
    | 'fast-tech-anti-crypto'
    | 'fast-tech-pro-crypto'
    | 'slow-tech-pro-crypto'
    | 'slow-tech-anti-crypto'
    | 'hybrid-anchor'
    | 'full-btc-schedule';

export const POLICY_SCENARIO_IDS: readonly PolicyScenarioId[] = [
    'pro-crypto',
    'anti-crypto',
    'fast-tech',
    'slow-tech',
    'fast-tech-anti-crypto',
    'fast-tech-pro-crypto',
    'slow-tech-pro-crypto',
    'slow-tech-anti-crypto',
    'hybrid-anchor',
    'full-btc-schedule'
] as const;

export type PolicyScenarioResolution =
    | { kind: 'deterministic'; outcome: 'yes' | 'no' }
    | { kind: 'base_probability' }
    | { kind: 'player_vote' };

function invert(outcome: 'yes' | 'no'): 'yes' | 'no' {
    return outcome === 'yes' ? 'no' : 'yes';
}

/**
 * How a scenario resolves a question: fixed branch, base-probability roll (combo axis conflict), or leave for players.
 */
export function getPolicyScenarioResolution(
    scenarioId: PolicyScenarioId,
    question: PolicyQuestion
): PolicyScenarioResolution {
    const axes = question.scenarioAxes;
    if (!axes) return { kind: 'player_vote' };

    if (scenarioId === 'hybrid-anchor' && axes.hybridAnchorOutcome != null) {
        return { kind: 'deterministic', outcome: axes.hybridAnchorOutcome };
    }
    if (scenarioId === 'full-btc-schedule' && axes.hybridAnchorOutcome != null) {
        return { kind: 'deterministic', outcome: invert(axes.hybridAnchorOutcome) };
    }

    const hasCrypto = axes.cryptoPro !== undefined;
    const hasTech = axes.techPro !== undefined;

    switch (scenarioId) {
        case 'hybrid-anchor':
        case 'full-btc-schedule':
            return { kind: 'player_vote' };
        case 'pro-crypto':
            if (!hasCrypto) return { kind: 'player_vote' };
            return { kind: 'deterministic', outcome: axes.cryptoPro! };
        case 'anti-crypto':
            if (!hasCrypto) return { kind: 'player_vote' };
            return { kind: 'deterministic', outcome: invert(axes.cryptoPro!) };
        case 'fast-tech':
            if (!hasTech) return { kind: 'player_vote' };
            return { kind: 'deterministic', outcome: axes.techPro! };
        case 'slow-tech':
            if (!hasTech) return { kind: 'player_vote' };
            return { kind: 'deterministic', outcome: invert(axes.techPro!) };
        case 'fast-tech-anti-crypto': {
            let cryptoOut: 'yes' | 'no' | undefined;
            let techOut: 'yes' | 'no' | undefined;
            if (hasCrypto) cryptoOut = invert(axes.cryptoPro!);
            if (hasTech) techOut = axes.techPro!;

            if (hasCrypto && hasTech) {
                if (cryptoOut !== undefined && techOut !== undefined && cryptoOut === techOut) {
                    return { kind: 'deterministic', outcome: cryptoOut };
                }
                return { kind: 'base_probability' };
            }
            if (hasCrypto) return { kind: 'deterministic', outcome: cryptoOut! };
            if (hasTech) return { kind: 'deterministic', outcome: techOut! };
            return { kind: 'player_vote' };
        }
        case 'fast-tech-pro-crypto': {
            let cryptoOut: 'yes' | 'no' | undefined;
            let techOut: 'yes' | 'no' | undefined;
            if (hasCrypto) cryptoOut = axes.cryptoPro!;
            if (hasTech) techOut = axes.techPro!;

            if (hasCrypto && hasTech) {
                if (cryptoOut !== undefined && techOut !== undefined && cryptoOut === techOut) {
                    return { kind: 'deterministic', outcome: cryptoOut };
                }
                return { kind: 'base_probability' };
            }
            if (hasCrypto) return { kind: 'deterministic', outcome: cryptoOut! };
            if (hasTech) return { kind: 'deterministic', outcome: techOut! };
            return { kind: 'player_vote' };
        }
        case 'slow-tech-pro-crypto': {
            let cryptoOut: 'yes' | 'no' | undefined;
            let techOut: 'yes' | 'no' | undefined;
            if (hasCrypto) cryptoOut = axes.cryptoPro!;
            if (hasTech) techOut = invert(axes.techPro!);

            if (hasCrypto && hasTech) {
                if (cryptoOut !== undefined && techOut !== undefined && cryptoOut === techOut) {
                    return { kind: 'deterministic', outcome: cryptoOut };
                }
                return { kind: 'base_probability' };
            }
            if (hasCrypto) return { kind: 'deterministic', outcome: cryptoOut! };
            if (hasTech) return { kind: 'deterministic', outcome: techOut! };
            return { kind: 'player_vote' };
        }
        case 'slow-tech-anti-crypto': {
            let cryptoOut: 'yes' | 'no' | undefined;
            let techOut: 'yes' | 'no' | undefined;
            if (hasCrypto) cryptoOut = invert(axes.cryptoPro!);
            if (hasTech) techOut = invert(axes.techPro!);

            if (hasCrypto && hasTech) {
                if (cryptoOut !== undefined && techOut !== undefined && cryptoOut === techOut) {
                    return { kind: 'deterministic', outcome: cryptoOut };
                }
                return { kind: 'base_probability' };
            }
            if (hasCrypto) return { kind: 'deterministic', outcome: cryptoOut! };
            if (hasTech) return { kind: 'deterministic', outcome: techOut! };
            return { kind: 'player_vote' };
        }
        default:
            return { kind: 'player_vote' };
    }
}
