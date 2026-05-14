import type { PolicyScenarioId } from './policyScenarioTypes';

export const POLICY_SCENARIO_LABELS: Record<PolicyScenarioId, string> = {
    'pro-crypto': 'Pro-crypto (policy auto)',
    'anti-crypto': 'Anti-crypto (policy auto)',
    'fast-tech': 'Fast tech (policy auto)',
    'slow-tech': 'Slow tech (policy auto)',
    'fast-tech-anti-crypto': 'Fast tech + anti-crypto (policy auto)',
    'fast-tech-pro-crypto': 'Fast tech + pro-crypto (policy auto)',
    'slow-tech-pro-crypto': 'Slow tech + pro-crypto (policy auto)',
    'slow-tech-anti-crypto': 'Slow tech + anti-crypto (policy auto)',
    'hybrid-anchor': 'Hybrid monetary anchor (policy auto)',
    'full-btc-schedule': 'Full Bitcoin standard schedule (policy auto)'
};
