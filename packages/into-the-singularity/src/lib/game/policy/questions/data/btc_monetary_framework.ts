import type { PolicyQuestion } from '../../../types/policy';

export const POLICY_QUESTIONS_BTC_MONETARY_FRAMEWORK: PolicyQuestion[] = [
    {
        id: 'btc_public_obligations_btc',
        milestoneId: 'advanced_llms',
        questionText:
            'Should governments accept Bitcoin on par with fiat for tax settlement and for quoting public-sector wages, while national budgets and accounts remain primarily denominated in fiat?',
        baseProbability: 0.38,
        requirements: ['advanced_llms'],
        effectsYes: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 4,
                description: 'Public acceptance and settlement use lift measured adoption'
            },
            {
                macroField: 'fiatConfidence',
                type: 'macro_delta',
                value: -2.5,
                description: 'Sovereigns partially step away from a single fiat unit of account'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.012,
                description: 'Transition complexity and rent-seeking fears rise'
            }
        ],
        effectsNo: [
            {
                macroField: 'fiatConfidence',
                type: 'macro_delta',
                value: 2,
                description: 'Clear fiscal reporting anchor in fiat'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 1.5,
                description: 'Private BTC use continues without a public-sector denomination shift'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Avoids a contested rewrite of public accounting norms'
            }
        ],
        consequenceYes:
            'Bitcoin sits beside fiat for taxes and public wages; budgets still read mainly in dollars, but settlement rails multiply.',
        consequenceNo:
            'Fiat remains the explicit unit for public obligations; Bitcoin competes mainly through private markets and reserves.',
        helpText:
            'This choice shapes whether the state treats BTC as a parallel public money or keeps all formal obligations in legacy fiat while still tolerating private BTC wealth.\n\nModel: Yes raises Bitcoin adoption but trims fiat confidence and stability slightly; No nudges confidence and stability up with smaller adoption gains.\n\nDownstream: Feeds the gradual Bitcoin transition ledger toward either a dated full standard or a permanent dual-tender anchor.',
        scenarioAxes: { hybridAnchorOutcome: 'no' }
    },
    {
        id: 'btc_public_sector_holdings',
        milestoneId: 'advanced_llms',
        questionText:
            'Should sovereign wealth funds and public pensions be required to hold a statutory minimum allocation in Bitcoin?',
        baseProbability: 0.36,
        requirements: ['advanced_llms'],
        effectsYes: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 3.5,
                description: 'Forced public demand for BTC as reserve collateral'
            },
            {
                macroField: 'debtToGdp',
                type: 'macro_delta',
                value: -0.008,
                description: 'Reserve diversification narrative supports consolidation talk'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.015,
                description: 'Young cohorts perceive generational lock-in of public savings'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.012,
                description: 'Avoids politicizing retirement savings in a volatile asset'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: -1,
                description: 'Public treasuries do not auto-bid spot markets'
            },
            {
                macroField: 'fiatConfidence',
                type: 'macro_delta',
                value: 1.5,
                description: 'Fiscal institutions stay chartered around conventional reserve baskets'
            }
        ],
        consequenceYes:
            'Public balance sheets must own BTC slices, concentrating sovereign demand and political risk in one volatile reserve.',
        consequenceNo:
            'Public funds stay out of mandated BTC; private and foreign accumulation dominates without a statutory public bid.',
        helpText:
            'Mandatory public BTC is a fast path to adoption but bakes volatility into pensions and sovereign wealth. A ban keeps public finance conventional while still allowing private BTC.\n\nModel: Yes raises adoption and trims debt-to-GDP talk slightly but cuts stability; No raises stability and fiat confidence modestly with a small adoption penalty.\n\nDownstream: Shifts the gradual-transition ledger toward a full scheduled standard versus a permanent dual-tender anchor.',
        scenarioAxes: { hybridAnchorOutcome: 'no' }
    },
    {
        id: 'btc_self_custody_tax_regime',
        milestoneId: 'advanced_llms',
        questionText:
            'Should large crypto wealth face aggressive mark-to-market and self-custody reporting taxes, rather than taxing mainly at regulated on-ramps on realization?',
        baseProbability: 0.34,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.018,
                description: 'Offshore gaps narrow; perceived fairness improves for non-holders'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: -3.5,
                description: 'Holding frictions and valuation disputes slow accumulation'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.03,
                description: 'Enforcement uncertainty keeps risk-off sentiment elevated'
            }
        ],
        effectsNo: [
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Self-custody and long holding stay comparatively lighter-touch'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Wealth concentration in early holders stays politically salient'
            },
            {
                macroField: 'regulatoryEnvironment',
                type: 'macro_delta',
                value: -0.02,
                description: 'Less harmonized surveillance of cold storage'
            }
        ],
        consequenceYes:
            'Tax authorities treat large cold-wallet balances like mark-to-market portfolios, with heavy reporting and periodic charges.',
        consequenceNo:
            'Revenue authorities lean on exchanges and banks; self-custodied stacks face lighter routine taxation.',
        helpText:
            'Mark-to-market regimes raise revenue and legitimacy among non-holders but are technically brittle and can depress adoption. On-ramp-only taxation is easier operationally but leaves perceived inequity.\n\nModel: Yes raises stability, cuts adoption, and lifts fear; No supports adoption and loosens cross-industry regulatory pressure slightly while trimming stability.\n\nDownstream: Feeds the hybrid-vs-full Bitcoin transition ledger.',
        scenarioAxes: { hybridAnchorOutcome: 'yes' }
    },
    {
        id: 'ubi_btc_levy_vs_fiat_tax',
        milestoneId: 'humanoid_1_per_100',
        questionText:
            'Should Universal Basic Income be funded partly through a transparent Bitcoin mining or protocol-linked levy, in addition to conventional fiat taxes?',
        baseProbability: 0.32,
        requirements: [{ decisionId: 'robot_value_distribution_method', value: 'no' }],
        effectsYes: [
            {
                macroField: 'ubiAmount',
                type: 'macro_delta',
                value: 3500,
                description: 'Levy lifts baseline UBI capacity'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2.5,
                description: 'Public finance formally touches the BTC rail'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.014,
                description: 'Miners and holders resist cross-subsidizing cash transfers'
            },
            {
                macroField: 'fiatConfidence',
                type: 'macro_delta',
                value: -1.5,
                description: 'Fiscal sovereignty feels partially outsourced to protocol rules'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.012,
                description: 'UBI stays inside conventional tax politics'
            },
            {
                macroField: 'fiatConfidence',
                type: 'macro_delta',
                value: 1.5,
                description: 'Treasury arithmetic stays legible in fiat'
            },
            {
                macroField: 'ubiAmount',
                type: 'macro_delta',
                value: -800,
                description: 'Without a dedicated BTC levy, UBI increments are more constrained'
            }
        ],
        consequenceYes:
            'Part of UBI is financed through a legislated BTC-side charge on mining or protocol flows, on top of ordinary fiat taxes.',
        consequenceNo:
            'UBI remains funded through conventional fiat taxation and transfers without a dedicated Bitcoin levy.',
        helpText:
            'After choosing taxation-plus-UBI over nationalization, societies still decide whether to tap Bitcoin-linked flows for redistribution.\n\nModel: Yes raises UBI and adoption but trims stability and fiat confidence; No improves stability and confidence at the cost of a lower UBI increment.\n\nDownstream: Influences the gradual-transition ledger between a permanent dual tender and a glide path to a full Bitcoin numeraire.',
        scenarioAxes: { hybridAnchorOutcome: 'no' }
    }
];
