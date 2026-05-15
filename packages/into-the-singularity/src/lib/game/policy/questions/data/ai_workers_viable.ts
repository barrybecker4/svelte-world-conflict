import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_AI_WORKERS_VIABLE: PolicyQuestion[] = [
    // ai_workers_viable
    {
        id: 'ai_own_property',
        milestoneId: 'ai_workers_viable',
        questionText: 'Should AI agents be able to own property (including digital assets and Bitcoin wallets)?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Faster economic activity ramp-up'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.03,
                description: 'More volatile economic activity'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.025,
                description: 'Public unease over machine-held bearer assets'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.083,
                description: 'Faster tech development'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 4,
                description: 'AI-directed wallets and automated custody expand on-chain activity'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slower growth of AI' },
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'More cautious growth' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.095,
                description: 'Slower AI tech development'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: -0.012,
                description: 'Human-only property rules calm some custody anxieties'
            }
        ],
        consequenceYes:
            'Faster, more volatile activity: AIs can hold property, including crypto wallets, accelerating adoption but raising oversight fears.',
        consequenceNo: 'Slower, more cautious growth: property and bearer assets stay human-facing by default.',
        industryBenefitYes: ['ai_ml'],
        helpText:
            'AI systems are now capable enough to hold and manage assets, including bearer instruments like Bitcoin. A yes vote treats them as economic actors who can open accounts, sign transactions, and accumulate digital collateral—speeding automation and BTC rails but inviting fraud, laundering, and novel enforcement gaps. A no vote keeps wallets and legal title human-centric, slowing those channels but simplifying liability.\n\nModel: Yes raises GDP, Bitcoin adoption, and the AI tech multiplier but cuts stability and nudges fear up; No slows GDP/AI tech, trims fear slightly, and raises stability. Global; AI industry label is flavor.\n\nDownstream: This unlocks or blocks later questions (e.g. AI legal personhood).',
        scenarioAxes: { cryptoPro: 'yes', techPro: 'yes' }
    },
    {
        id: 'corporate_highly_progressive_tax',
        milestoneId: 'ai_workers_viable',
        questionText: 'Should we adopt a highly progressive corporate tax system for large, profitable companies?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.008,
                description: 'Higher effective rates on largest firms dampen headline growth slightly'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: -0.027,
                description: 'Slower cross-sector R&D from higher effective rates on frontier firms'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.025,
                description: 'Perceived fairness reduces polarization'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: -0.02, description: 'Less anxiety over inequality' }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.004,
                description: 'Flatter system keeps marginal incentives for large firms'
            },
            {
                macroField: 'globalTechProgressPolicyMultiplier',
                type: 'macro_delta',
                value: 0.033,
                description: 'Stronger retained earnings for frontier firms lift R&D'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Inequality concerns weigh on legitimacy'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.015,
                description: 'More public unease about concentration'
            }
        ],
        consequenceYes:
            'Corporate income tax becomes highly progressive, with much higher effective tax rates on the largest and most profitable firms.',
        consequenceNo:
            'Corporate tax remains a relatively flat system, keeping effective tax rates similar across firms regardless of size.',
        helpText:
            'As AI and automation drive corporate profits, societies may choose between a relatively flat corporate tax regime or a highly progressive one that places a larger burden on the biggest, most profitable companies.\n\nModel: Yes lowers GDP growth slightly, trims global tech progress multiplier, raises political stability, and lowers fear index (scaled in simulation); No raises GDP slightly, boosts global tech progress multiplier, and moves stability/fear the other way. Also sets corporate tax to progressive on Yes and flat on No.\n\nDownstream: Shifts GDP growth, tech pace, political stability, and public anxiety; also switches flat vs progressive corporate tax in simulation.',
        scenarioAxes: { techPro: 'no' }
    }
];
