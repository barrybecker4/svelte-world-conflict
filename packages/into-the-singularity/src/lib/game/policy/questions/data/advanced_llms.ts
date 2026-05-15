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
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.014,
                description: 'Heavier compliance and reporting burdens slow some AI-adjacent research paths',
                antiTechWeight: 0.5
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
                value: 0.033,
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
            'As digital assets grow, governments can treat them like a parallel financial system to tax and fence off from banks, or leave room for self-custody and experimentation. Strict regulation and taxation may include things like mining taxes, no de minimis exemption, limits on crypto lending yield, and stronger separation between banking and crypto.\n\nModel: Yes moves global Bitcoin adoption down, raises regulatory strictness for all industries equally, nudges political stability up, and trims the AI tech multiplier slightly. No does the opposite on adoption and stability and speeds AI research modestly. The “finance” tailwind label is narrative flavor; mechanics are macro-wide plus adoption.\n\nDownstream: A yes vote makes a coordinated global CBDC push more likely and weighs on Bitcoin adoption; a no vote modestly supports adoption and a looser boundary with legacy finance. If you vote **yes** here, a follow-on question may appear on whether to escalate to full debanking and chokepoint-style measures against crypto.',
        scenarioAxes: { cryptoPro: 'no', techPro: 'no' }
    },

    {
        id: 'debank_crypto',
        milestoneId: 'advanced_llms',
        questionText:
            'Should governments go beyond strict crypto rules to actively debank the industry—cutting fiat rails, sanctioning mixers, and taxing or freezing flows—to stop capital flight from fiat into Bitcoin?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'strict_crypto_regulation', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: -8,
                description: 'Chokepoints and off-ramp blocks sharply slow retail and institutional BTC accumulation'
            },
            {
                macroField: 'assetPriceBitcoin',
                type: 'macro_delta',
                value: -0.11,
                description: 'Liquidity and banking access shocks hit spot markets and leveraged exposure'
            },
            {
                macroField: 'regulatoryEnvironment',
                type: 'macro_delta',
                value: 0.035,
                description: 'Cross-border coordination treats crypto as a systemic flight-risk vector'
            },
            {
                macroField: 'fiatConfidence',
                type: 'macro_delta',
                value: 0.025,
                description: 'State-led rails and enforcement reinforce demand for sovereign digital money'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.04,
                description: 'Enforcement sweeps and account freezes raise risk-off sentiment'
            }
        ],
        effectsNo: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Authorities keep harsh rules but stop short of a full banking blockade'
            },
            {
                macroField: 'assetPriceBitcoin',
                type: 'macro_delta',
                value: 0.025,
                description: 'Relief rally as worst-case debanking is avoided'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.008,
                description: 'Ongoing tension between fiat controls and open crypto access'
            }
        ],
        consequenceYes:
            'Operation Chokepoint–style pressure, payment-rail limits on off-ramps, mixer sanctions and asset freezes, and punitive taxation land on the industry—spot prices and adoption both take a heavy hit while CBDC pilots accelerate.',
        consequenceNo:
            'Strict regulation stays in force, but regulators avoid a full debanking war; Bitcoin remains tradable with friction rather than cut off from the banking system.',
        industryBenefitYes: ['finance'],
        helpText:
            'After strict regulation, governments can still choose whether to escalate into an explicit campaign to strand crypto on fiat rails: deny bank accounts to exchanges and miners, block card and ACH off-ramps, blacklist mixers and high-risk addresses, and use taxes and freezes to deter flight from sovereign currencies into Bitcoin.\n\nModel: Yes applies another large adoption penalty, a multiplicative drop in Bitcoin spot USD, tighter regulation economy-wide, higher fiat confidence, and a higher fear index. No partially relieves adoption and spot versus that path and trims political stability slightly.\n\nDownstream: Yes further raises the odds of a global CBDC launch event and weighs on Bitcoin-tilted black swans; no avoids the worst-case chokepoint stack.',
        scenarioAxes: { cryptoPro: 'no' }
    }
];
