import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_ADVANCED_LLMS: PolicyQuestion[] = [
    // advanced_llms
    {
        id: 'strict_crypto_regulation',
        milestoneId: 'advanced_llms',
        questionText: 'Should there be strict regulation and taxation of cryptocurrencies?',
        baseProbability: 0.42,
        requirements: [],
        effectsYes: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: -4,
                description: 'Heavier compliance and taxes dampen retail and institutional adoption'
            },
            {
                macroField: 'regulatoryEnvironment',
                type: 'macro_delta',
                value: 0.04,
                description: 'Tighter rules across industries as crypto is brought inside the perimeter'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Clear rules reduce some fraud and consumer-harm scandals'
            }
        ],
        effectsNo: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Lighter rules keep on-ramps and experimentation easier'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.04,
                description: 'More open compute and data regimes speed AI research'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.005,
                description: 'Ongoing scams and losses fuel backlash'
            }
        ],
        consequenceYes:
            'Crypto faces mining taxes, stricter reporting, limits on interest-like products, and clearer walls between banking and crypto—often paving the way for state-backed digital money.',
        consequenceNo:
            'Crypto remains relatively light-touch versus traditional finance, preserving access and innovation but with less formal separation from the banking system.',
        industryBenefitYes: ['finance'],
        helpText:
            'As digital assets grow, governments can treat them like a parallel financial system to tax and fence off from banks, or leave room for self-custody and experimentation. Strict regulation and taxation may include things like mining taxes, no de minimis exemption, limits on crypto lending yield, and stronger separation between banking and crypto.\n\nModel: Yes moves global Bitcoin adoption down, raises regulatory strictness for all industries equally, and nudges political stability up. No does the opposite on adoption and stability. The “finance” tailwind label is narrative flavor; mechanics are macro-wide plus adoption.\n\nDownstream: A yes vote makes a coordinated global CBDC push more likely and weighs on Bitcoin adoption; a no vote modestly supports adoption and a looser boundary with legacy finance.'
    }
];
