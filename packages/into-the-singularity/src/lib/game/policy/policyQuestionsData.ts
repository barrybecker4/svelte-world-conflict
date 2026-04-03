// Policy question catalog - ethical and political decisions tied to tech milestones

import type { PolicyQuestion } from '../types/policy';

export const POLICY_QUESTIONS: PolicyQuestion[] = [
    // advanced_llms
    {
        id: 'strict_crypto_regulation',
        milestoneId: 'advanced_llms',
        questionText:
            'Should there be strict regulation and taxation of cryptocurrencies?',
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
            'As digital assets grow, governments can treat them like a parallel financial system to tax and fence off from banks, or leave room for self-custody and experimentation. Strict regulation and taxation may include things like mining taxes, no de minimis exemption, limits on crypto lending yield, and stronger separation between banking and crypto.\n\nDownstream: A yes vote makes a coordinated global CBDC push more likely and weighs on Bitcoin adoption; a no vote modestly supports adoption and a looser boundary with legacy finance.'
    },

    // ai_workers_viable
    {
        id: 'ai_own_property',
        milestoneId: 'ai_workers_viable',
        questionText: 'Should AI agents be able to own property?',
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
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.05,
                description: 'Faster tech development'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 5,
                description: 'AI can self-custody bitcoin more easily'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower growth of AI' },
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'More cautious growth' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower AI tech development'
            }
        ],
        consequenceYes: 'Faster, more volatile economic activity ramps up',
        consequenceNo: 'Slower, more cautious growth of AI',
        industryBenefitYes: ['ai_ml'],
        helpText:
            'AI systems are now capable enough to hold and manage assets. Societies must decide whether to treat them as economic actors with property rights, or restrict ownership to humans only.\n\nDownstream: This unlocks or blocks later questions (e.g. AI legal personhood).'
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
            'As AI and automation drive corporate profits, societies may choose between a relatively flat corporate tax regime or a highly progressive one that places a larger burden on the biggest, most profitable companies.\n\nDownstream: Shifts GDP growth, political stability, and public anxiety; also switches flat vs progressive corporate tax in simulation.'
    },

    // proto_agi (requires ai_own_property:yes)
    {
        id: 'ai_legal_personhood',
        milestoneId: 'proto_agi',
        questionText: 'Should sufficiently advanced AI systems be granted legal personhood?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'ai_own_property', value: 'yes' }],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.05, description: 'More social unrest' },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.02,
                description: 'Higher economic activity and consumption'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster AI integration'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Risk of AI discontent'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slow growth in economy' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slower AI growth'
            }
        ],
        consequenceYes: 'More social unrest, but also higher economic activity and consumption',
        consequenceNo: 'Risk of AI discontent. Slower growth in the economy',
        industryBenefitYes: ['ai_ml'],
        helpText:
            'With AI able to own property, the next step is rights and responsibilities before the law. Granting legal personhood shapes how AI integrates into contracts, liability, and society.\n\nDownstream: Required "yes" for AI political office and other personhood-dependent questions.'
    },

    // agi
    {
        id: 'ai_political_office',
        milestoneId: 'agi',
        questionText: 'Should AI entities be able to run for political office?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.05,
                description: 'Risk of AI going rogue'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Perhaps better governance' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.02,
                description: 'Faster advancement'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'More cautious advancement'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.005,
                description: 'Slower regulation and economy'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower advancement'
            }
        ],
        consequenceYes: 'Perhaps better governance, but also risk of AI being controlled or going rogue',
        consequenceNo: 'Slower, but more cautious advancement of regulation and economy',
        industryBenefitYes: ['ai_ml'],
        helpText:
            'Legal personhood for AI raises political representation: participation in governance could change policy-making; excluding AI may fuel claims of taxation or obligation without representation.\n\nDownstream: Only appears if AI legal personhood was approved.'
    },
    {
        id: 'kill_sentient_ai',
        milestoneId: 'agi',
        questionText: 'Should humans be allowed to "kill" or permanently delete a sentient AI?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.05,
                description: 'Higher risk of AI turning against humans'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Ability to stop rogue AI'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.03,
                description: 'AIs faster to integrate into society'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster integration' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster robot integration'
            }
        ],
        consequenceYes: 'Higher risk of AI turning against humans, but also more likely we can stop them if they do',
        consequenceNo: 'AIs are faster to integrate into society with other humans',
        industryBenefitNo: ['ai_ml'],
        helpText:
            'Granting personhood to AI raises the stakes for shutting down harmful or rogue systems. The answer affects both our ability to stop them and the moral status we assign to sentient AI.\n\nDownstream: Only asked if legal personhood was approved.'
    },
    {
        id: 'ai_ethical_lethal_decisions',
        milestoneId: 'agi',
        questionText:
            'Should AI systems ever be permitted to make ethical and lethal decisions without human approval?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'no' }],
        effectsYes: [
            {
                macroField: 'aiProductivityGain',
                type: 'macro_delta',
                value: 0.07,
                description: 'Healthcare, military, legal more efficient'
            },
            {
                macroField: 'unemploymentRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Less human employment in those fields'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.04,
                description: 'Faster AI deployment'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Less risk of AI mistakes at scale'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.008,
                description: 'Professions change slower'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower AI rollout'
            }
        ],
        consequenceYes:
            'Healthcare, military, and legal professions become more efficient; less human employment there',
        consequenceNo: 'Healthcare, military, and law do not change as fast; less risk of AI mistakes on a large scale',
        industryBenefitYes: ['ai_ml'],
        industryTamEffectsYes: [{ target: 'ai_ml', factor: 1.05 }],
        helpText:
            'Where human-in-the-loop is not required, AI can make life-and-death or high-stakes ethical decisions in healthcare, military, and legal systems. The tradeoff is speed and scale versus human oversight and accountability.\n\nDownstream: Only if legal personhood was rejected. Unlocks police-armed-robots question.'
    },
    {
        id: 'ai_global_limits',
        milestoneId: 'agi',
        questionText: 'Should there be treaties for global limits on AI capabilities that no nation may exceed?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.03,
                description: 'Slower, safer AI development'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.01,
                description: 'Slower technological growth'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.05,
                description: 'Slower AI development'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.02, description: 'Faster AI development' },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.03, description: 'Greater risk of rogue AI' },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.05,
                description: 'Faster AI development'
            }
        ],
        consequenceYes: 'Slower, safer AI development, but also slower economic and technological growth',
        consequenceNo: 'Faster AI development and economic growth, but also greater risk of rogue AI causing harm',
        industryBenefitNo: ['ai_ml'],
        industryTamEffectsYes: [{ target: 'ai_ml', factor: 0.95 }],
        helpText:
            'Nations can race ahead on AI capability or agree to treaties that cap what any country may build. The choice balances competitiveness and safety and whether alignment with human values is a precondition for development.\n\nDownstream: Yes unlocks the alignment-pause question; affects AI/ML industry TAM.'
    },
    {
        id: 'ai_alignment',
        milestoneId: 'agi',
        questionText: 'Should AI development be paused if we cannot guarantee alignment with human values?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'ai_global_limits', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.02, description: 'AI development slows' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'More guardrails in place'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: -0.08,
                description: 'AI development pauses'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'AI development faster' },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.05,
                description: 'Greater risks of AI harming humanity'
            },
            {
                macroField: 'techProgressMultiplier_ai',
                type: 'macro_delta',
                value: 0.05,
                description: 'AI development accelerates'
            }
        ],
        consequenceYes: 'AI development slows, but more guardrails are put in place',
        consequenceNo: 'AI development is faster, but greater risks of AI killing or enslaving humanity',
        industryBenefitNo: ['ai_ml'],
        helpText:
            'Under global limits, the next step is precaution: pause development until alignment with human values is guaranteed. This pits safety against the risk of falling behind or leaving alignment unsolved.\n\nDownstream: Only asked if global AI limits were approved. Affects pace toward singularity.'
    },

    // humanoid_1_per_1000
    {
        id: 'robot_weapons_banned',
        milestoneId: 'humanoid_1_per_1000',
        questionText: 'Should autonomous weapons be banned under international law?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slower military AI development'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.003,
                description: 'Disadvantage to compliant nations'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower military robotics'
            }
        ],
        effectsNo: [
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.03,
                description: 'Higher risk of Skynet situation'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Wars increasingly waged by robots'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.02,
                description: 'Faster military robotics'
            }
        ],
        consequenceYes: 'Disadvantage to countries that follow that law. Slower military development of AI',
        consequenceNo: 'Wars increasingly waged by robots. Slightly higher risk of robots exterminating humans',
        industryBenefitNo: ['robotics', 'defense'],
        industryTamEffectsYes: [
            { target: 'robotics', factor: 0.95 },
            { target: 'defense', factor: 0.95 }
        ],
        helpText:
            'Lethal systems that can act without a human in the loop are already feasible. Banning them under international law could slow an arms race but disadvantage compliant nations; allowing them accelerates military robotics and risk.\n\nDownstream: Affects robotics and defense industry TAM and event probabilities.'
    },
    {
        id: 'robot_emotional_bonds',
        milestoneId: 'humanoid_1_per_100',
        questionText: 'Is it acceptable to create robots designed to form emotional bonds with humans?',
        baseProbability: 0.55,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'More robot adoption in homes'
            },
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 1,
                description: 'Robots replace healthcare workers'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: 0.02,
                description: 'Faster robot adoption'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.008,
                description: 'Slows integration of robots'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.008,
                description: 'More distrust of robots'
            },
            {
                macroField: 'techProgressMultiplier_robotics',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slower robot integration'
            }
        ],
        consequenceYes: 'More robot adoption in homes. More robots replace healthcare',
        consequenceNo: 'Slows integration of robots into society. More distrust of robots',
        industryBenefitYes: ['robotics'],
        industryTamEffectsYes: [{ target: 'robotics', factor: 1.08 }],
        helpText:
            'Companion and care robots that elicit attachment could improve adoption and wellbeing—but also raise questions about dependency and what we owe to entities that seem to care.\n\nDownstream: Yes unlocks the robot-sex question; affects robotics TAM.'
    },
    {
        id: 'robot_value_distribution',
        milestoneId: 'humanoid_1_per_100',
        questionText:
            'If robots and AI generate most economic value, should all humans receive a share regardless of contribution?',
        baseProbability: 0.55,
        requirements: [],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'Less inequality' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'People have money to spend' }
        ],
        effectsNo: [
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.03, description: 'More inequality' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.015, description: 'Wealth increases faster' }
        ],
        consequenceYes: 'Less inequality. People have money to spend on products produced by robots',
        consequenceNo: 'More inequality. Company shareholders get massive wealth. Wealth increases faster',
        helpText:
            'As robots and AI generate most economic value, who should benefit? The question of universal distribution versus ownership by capital and firms will define inequality and demand in the economy.\n\nDownstream: Yes unlocks the socialism-vs-UBI distribution method question.'
    },
    {
        id: 'robot_value_distribution_method',
        milestoneId: 'humanoid_1_per_100',
        questionText:
            'How should economic value from robots be distributed - via socialism (yes) or taxation and UBI (no)?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'robot_value_distribution', value: 'yes' }],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'Even distribution' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.015, description: 'Nationalized companies' }
        ],
        effectsNo: [
            { macroField: 'ubiAmount', type: 'macro_delta', value: 2000, description: 'UBI distributed' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'Higher corporate tax' }
        ],
        consequenceYes: 'All companies nationalized and profits evenly distributed to all people',
        consequenceNo: 'Corporate tax rates increased; money distributed via Universal Basic Income',
        helpText:
            'Once the decision is to share value from robots, the mechanism matters: collective ownership and redistribution (socialism) versus taxation and UBI within a market economy. The choice shapes incentives and long-run growth.\n\nDownstream: Only asked if value-distribution was approved. Shapes long-run political economy.'
    },
    {
        id: 'robot_police',
        milestoneId: 'humanoid_1_per_10',
        questionText: 'Should police be permitted to deploy armed robots?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'ai_ethical_lethal_decisions', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.03,
                description: 'Crime goes down dramatically'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.02, description: 'Potential for misuse' }
        ],
        effectsNo: [{ macroField: 'politicalStability', type: 'macro_delta', value: 0, description: 'Status quo' }],
        consequenceYes: 'Crime goes down dramatically. Some potential for misuse',
        consequenceNo: 'Status quo',
        industryTamEffectsYes: [{ target: 'ai_ml', factor: 0.96 }],
        helpText:
            'Armed robots could dramatically cut crime but also enable state or corporate misuse. The decision arises once AI is permitted to make lethal decisions without human approval.\n\nDownstream: Only if AI lethal decisions were approved. Slightly reduces AI/ML TAM.'
    },
    {
        id: 'robot_sex',
        milestoneId: 'humanoid_1_per_10',
        questionText: 'Is it ethical to create humanoid robots for sexual or romantic purposes?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'robot_emotional_bonds', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'More robot adoption' },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: 'Moral decay concerns' }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.004, description: 'Slows integration' }
        ],
        consequenceYes: 'More robot adoption. Moral decay. Robots replace many sex workers',
        consequenceNo: 'Slows integration of robots into society',
        industryBenefitYes: ['robotics'],
        industryBenefitNo: ['ai_ml'],
        industryTamEffectsYes: [
            { target: 'robotics', factor: 1.05 },
            { target: 'ai_ml', factor: 0.97 }
        ],
        helpText:
            'Companion robots can be extended to romantic or sexual purposes. Allowing that market affects human relationships and labor; prohibiting it slows integration in other domains.\n\nDownstream: Only if emotional-bonds robots were approved. Affects robotics and AI/ML TAM.'
    },
    {
        id: 'robot_contracts',
        milestoneId: 'humanoid_1_per_1',
        questionText: 'Should robots be permitted to own property or enter contracts?',
        baseProbability: 0.5,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster robot integration' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Human dissatisfaction'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Robot economic integration boosts adoption'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Robot dissatisfaction and protest'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.004, description: 'Slower integration' }
        ],
        consequenceYes: 'Faster integration of robots into society. Potential for human dissatisfaction',
        consequenceNo: 'Potential for robot dissatisfaction and protest',
        industryBenefitYes: ['robotics', 'ai_ml'],
        helpText:
            'Legal personhood for AI leads to the economy: participation as independent actors (contracts, property in their own name) or only through human owners. The choice shapes how robotics and AI/ML integrate into markets.\n\nDownstream: Only if AI legal personhood was approved. Affects robotics and AI/ML industries.'
    },
    {
        id: 'robot_responsibility',
        milestoneId: 'humanoid_1_per_1',
        questionText:
            'When a robot causes harm, should it ever be the robot (rather than its creators or owners) that is held responsible?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'ai_legal_personhood', value: 'yes' }],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster robot integration' }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'More robot safety guardrails'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower development' }
        ],
        consequenceYes: 'Faster robot integration into society',
        consequenceNo: 'Slower development of robots, more robot safety guardrails',
        industryBenefitYes: ['robotics'],
        helpText:
            'Assigning liability for harm caused by robots shapes both innovation and accountability. Holding the robot itself liable could accelerate integration; holding creators or owners liable may improve safety and clarity.\n\nDownstream: Only if legal personhood was approved. Affects robotics industry.'
    },

    // fusion_5_percent
    {
        id: 'energy_developing_transition',
        milestoneId: 'fusion_5_percent',
        questionText: 'Should wealthy nations be required to fund energy transitions in developing nations?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: -0.05,
                description: 'Helps reach climate goals'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Large cost to developed nations'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'More inequality between nations'
            },
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slower to solve climate change'
            }
        ],
        consequenceYes: 'Helps reach climate change goals at expense of large cost to developed nations',
        consequenceNo: 'More inequality between nations. Slower to solve climate change',
        industryBenefitYes: ['energy'],
        helpText:
            'Fusion and clean energy are capital-intensive; developing nations may not afford the transition alone. Who pays—and whether funding is mandatory—balances climate goals against cost and sovereignty.\n\nDownstream: Yes unlocks the fusion-commons question; benefits energy industry.'
    },
    {
        id: 'fusion_commons',
        milestoneId: 'fusion_5_percent',
        questionText:
            'If fusion power becomes widespread, should it be treated as a global commons rather than national property?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'energy_developing_transition', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: -0.04,
                description: 'Helps reach climate goals'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.02,
                description: 'Some nations may use for nefarious purposes'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Developing nations catch up'
            },
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: -0.02,
                description: 'Greater global economic activity'
            }
        ],
        consequenceYes: 'Helps reach climate goals. Some nations may use technology for nefarious purposes',
        consequenceNo: 'Developing nations catch up faster. Greater global economic activity',
        industryBenefitYes: ['energy'],
        helpText:
            'Widespread fusion creates a fork: treat it as a global commons (no nation owns it) or allow national property. Commons could speed climate progress but reduce incentives; ownership could fuel development and inequality.\n\nDownstream: Only if energy-developing-transition was approved. Affects energy industry.'
    },

    // fusion_10_percent
    {
        id: 'energy_limits',
        milestoneId: 'fusion_10_percent',
        questionText: 'Should there be upper limits on individual or corporate energy consumption?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            { macroField: 'energyCostMultiplier', type: 'macro_delta', value: -0.03, description: 'More efficient' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slower expansion' },
            {
                macroField: 'techProgressMultiplier_energy',
                type: 'macro_delta',
                value: -0.04,
                description: 'Slower tech expansion'
            }
        ],
        effectsNo: [
            {
                macroField: 'energyCostMultiplier',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slightly higher energy costs'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster expansion' },
            {
                macroField: 'techProgressMultiplier_energy',
                type: 'macro_delta',
                value: 0.02,
                description: 'Faster expansion'
            }
        ],
        consequenceYes: 'Slower, more efficient, more cautious economic and technological expansion',
        consequenceNo: 'Slightly higher energy costs',
        industryBenefitNo: ['energy'],
        helpText:
            'Abundant fusion could enable unlimited consumption or be capped to curb waste and environmental impact. Limits would slow expansion but encourage efficiency; no limits would maximize growth at the cost of sustainability.\n\nDownstream: Affects energy industry TAM and tech progress.'
    },

    // gene_editing_diseases
    {
        id: 'genetic_enhancement',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Should genetic enhancement of human embryos be permitted?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 2,
                description: 'Faster progress to disease eradication'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Mistakes cause deformities'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster biotech progress'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.005,
                description: 'Slower technological advancement'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slower biotech progress'
            }
        ],
        consequenceYes: 'Faster progress toward disease eradication. Mistakes result in babies with deformities',
        consequenceNo: 'Humans stay as they are. Somewhat slower technological advancement',
        industryBenefitYes: ['biotech'],
        helpText:
            'Gene editing can eliminate disease or enhance embryos. Allowing enhancement at all balances medical benefit against the risk of mistakes and a shift in what it means to be human.\n\nDownstream: Yes unlocks genetic-capabilities and related questions; benefits biotech.'
    },
    {
        id: 'genetic_capabilities',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Is it acceptable to create humans with capabilities beyond the current natural range?',
        baseProbability: 0.4,
        requirements: [{ decisionId: 'genetic_enhancement', value: 'yes' }],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 2, description: 'Humans evolve faster' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Evolution now controlled by AI and humans'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Humans evolve slower' }
        ],
        consequenceYes: 'Humans start to evolve faster. Direction controlled by AI and humans rather than nature',
        consequenceNo: 'Humans evolve slower',
        helpText:
            'Once enhancement for disease is allowed, the frontier shifts to pushing past the current human range. The stakes rise: are we only healing, or deliberately redesigning the species?\n\nDownstream: Only if genetic enhancement was approved. Unlocks parent choice and chimeras questions.'
    },
    {
        id: 'should_eliminate_all_disease',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Should we eliminate genetic diseases from the human gene pool if we can?',
        baseProbability: 0.6,
        requirements: [],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 3,
                description: 'Faster progress toward curing all disease'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Unintended consequences possible'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster biotech progress'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Slower progress' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'More cautious progress' }
        ],
        consequenceYes:
            'Faster progress toward curing all disease. Possible unintended consequences. More elderly people',
        consequenceNo: 'Slower, more cautious progress',
        industryBenefitYes: ['biotech'],
        helpText:
            'Heritable genetic diseases may soon be editable out of the gene pool. The stakes include eradication of suffering, unintended consequences, equity of access, and lasting demographic change.\n\nDownstream: Affects biotech industry and demographic trends.'
    },

    // gene_editing_many_diseases
    {
        id: 'genetic_parent_choice',
        milestoneId: 'gene_editing_many_diseases',
        questionText: "Should parents have the right to select or modify their children's traits?",
        baseProbability: 0.45,
        requirements: [{ decisionId: 'genetic_capabilities', value: 'yes' }],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 2, description: 'Humans evolve faster' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Parents may choose strange things'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Humans evolve slower' }
        ],
        consequenceYes: 'Humans evolve faster. Parents might choose strange things. Child has no say',
        consequenceNo: 'Humans evolve slower',
        industryBenefitYes: ['biotech'],
        helpText:
            "Once enhancement beyond the natural range is possible, parental choice over children's traits pits autonomy and potential benefit against the child's inability to consent and the risk of harmful or frivolous choices.\n\nDownstream: Only if genetic capabilities was approved. Unlocks enhancement-for-all question."
    },
    {
        id: 'genetic_enhancement_for_all',
        milestoneId: 'gene_editing_many_diseases',
        questionText: 'Must human genetic enhancement be available to all, or may only some access it?',
        baseProbability: 0.5,
        requirements: [{ decisionId: 'genetic_parent_choice', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Highly diverse outcomes'
            },
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 1.5,
                description: 'Custom tailoring widespread'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Humans evolve slower' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.03,
                description: 'Inequality in enhancement access'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'Less costly to implement' }
        ],
        consequenceYes: 'Highly diverse outcomes. Choices based on fad or fashion possible',
        consequenceNo: 'Humans evolve slower',
        helpText:
            'Where parental enhancement is allowed, access becomes the next divide. Universal access could reduce inequality but increase cost; restricted access could create an enhancement elite and fuel unrest.\n\nDownstream: Only if parent choice was approved.'
    },
    {
        id: 'pursue_life_extension',
        milestoneId: 'gene_editing_many_diseases',
        questionText: 'Should radical life extension (living 200+ years) be pursued?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 5,
                description: 'Path toward longevity escape velocity'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Social and economic consequences'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Longer-lived people have lower time preference'
            },
            {
                macroField: 'techProgressMultiplier_biotech',
                type: 'macro_delta',
                value: 0.04,
                description: 'Faster biotech and longevity research'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Rate of increase slows' }
        ],
        consequenceYes: 'Path toward longevity escape velocity. Social and economic consequences for more elderly',
        consequenceNo: 'Rate at which life expectancy increases slows',
        industryBenefitYes: ['biotech'],
        industryTamEffectsYes: [{ target: 'biotech', factor: 1.1 }],
        helpText:
            'Living 200+ years may soon be within reach. Pursuing it could transform society, work, and demographics; forgoing it preserves the status quo but leaves a possible escape from aging on the table.\n\nDownstream: Yes unlocks life-extension-for-all; boosts biotech TAM.'
    },
    {
        id: 'life_extension_available_for_all',
        milestoneId: 'gene_editing_many_diseases',
        questionText: 'If life extension becomes possible, must it be available to everyone?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'pursue_life_extension', value: 'yes' }],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 5, description: 'More old people' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Overpopulation concerns'
            },
            {
                macroField: 'bitcoinAdoption',
                type: 'macro_delta',
                value: 2,
                description: 'Broader population with longer time horizons'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.03,
                description: 'Inequality as wealthy accumulate'
            },
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 2, description: 'Limited access' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.005, description: 'Less costly to implement' }
        ],
        consequenceYes:
            'More extreme social and economic consequences. Possible overpopulation if birth rates do not drop',
        consequenceNo: 'Inequality as those with access accumulate even more wealth',
        industryBenefitYes: ['biotech'],
        helpText:
            'Once life extension exists, access divides society. Universal access could cause overpopulation and fiscal strain; restricted access could create a long-lived elite and deepen inequality.\n\nDownstream: Only if pursue-life-extension was approved. Affects biotech.'
    },
    {
        id: 'chimeras',
        milestoneId: 'cancer_cured',
        questionText: 'Should human-animal chimeras be allowed?',
        baseProbability: 0.35,
        requirements: [{ decisionId: 'genetic_capabilities', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'lifeExpectancy',
                type: 'macro_delta',
                value: 1,
                description: 'Humans with animal attributes'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Mistakes may cause freaks'
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Slower evolution' },
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.01, description: 'Safer evolution' }
        ],
        consequenceYes: 'Humans with attributes of animals. Faster evolution. Mistakes may cause freaks',
        consequenceNo: 'Slower, safer human evolution',
        industryBenefitYes: ['biotech'],
        helpText:
            'Mixing human and animal cells in embryos could advance research and eventually produce novel beings. The line between human and animal becomes blurry; mistakes could cause serious harm.\n\nDownstream: Only if genetic capabilities was approved. Benefits biotech.'
    },

    // consumer_bci
    {
        id: 'tech_read_thoughts',
        milestoneId: 'consumer_bci',
        questionText: 'Should thoughts ever be readable by external technology?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster progress' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Major privacy concerns'
            },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster BCI (Brain Computer Interface) progress'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slower BCI progress' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.03,
                description: 'Slower BCI progress'
            }
        ],
        consequenceYes: 'Faster progress. Many interesting applications. Major privacy concerns',
        consequenceNo: 'Status quo, slower BCI progress',
        industryBenefitYes: ['consumer_tech'],
        helpText:
            'Technology that can decode or influence mental states is advancing. The benefits for communication, medicine, and control are large, but so are the risks to privacy and autonomy.\n\nDownstream: Affects neurotech progress and consumer tech industry.'
    },
    {
        id: 'cognitive_enhancement',
        milestoneId: 'consumer_bci',
        questionText: 'Should cognitive enhancement via neural implants be permitted?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'aiProductivityGain',
                type: 'macro_delta',
                value: 0.05,
                description: 'Faster human evolution'
            },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.02, description: 'More inequality' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: 0.03,
                description: 'Faster neurotech progress'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower progress' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slower neurotech progress'
            }
        ],
        consequenceYes: 'Faster human evolution, faster tech progress, more inequality',
        consequenceNo: 'Slower, more cautious progress',
        industryBenefitYes: ['consumer_tech', 'semiconductors'],
        helpText:
            'Neural implants could enhance cognition, blurring the line between human and augmented. The decision affects equality, employability, and how we define human capability and rights.\n\nDownstream: Yes unlocks enhanced-individuals responsibilities and mind-upload questions.'
    },

    // cognitive_enhancement (neurotech)
    {
        id: 'cognitive_enhancement_responsibilities',
        milestoneId: 'cognitive_enhancement',
        questionText: 'Should enhanced individuals have additional rights or responsibilities?',
        baseProbability: 0.45,
        requirements: [{ decisionId: 'cognitive_enhancement', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'aiProductivityGain',
                type: 'macro_delta',
                value: 0.05,
                description: 'Certain jobs require enhancements'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Job restrictions by enhancement'
            }
        ],
        effectsNo: [{ macroField: 'politicalStability', type: 'macro_delta', value: 0.01, description: 'Status quo' }],
        consequenceYes: 'Certain jobs may only be open to those with enhancements (astronaut, researcher, soldier)',
        consequenceNo: 'Status quo',
        helpText:
            'Cognitively enhanced individuals may outperform others in key roles. Society must decide whether to treat them the same before the law or assign different rights or responsibilities (e.g. job requirements, legal duties).\n\nDownstream: Only if cognitive enhancement was approved.'
    },
    {
        id: 'mind_upload_continuation',
        milestoneId: 'cognitive_enhancement',
        questionText: 'Should "uploading" a mind to a computer be considered a continuation of the original person?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Faster progress and adoption'
            },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: 0.02,
                description: 'Faster mind-upload progress'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Uploaded entity may not have same rights'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower adoption' },
            {
                macroField: 'techProgressMultiplier_neurotech',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slower adoption'
            }
        ],
        consequenceYes: 'Faster progress and adoption of such technology',
        consequenceNo: 'The uploaded entity is distinct and may not have the same rights',
        helpText:
            'Mind-upload technology forces a choice about identity: same person or copy? The answer drives law, inheritance, rights, and how we treat digital beings—and how quickly the technology is adopted.\n\nDownstream: Affects neurotech progress and future identity law.'
    },

    // quantum_10_qubits
    {
        id: 'quantum_crack_weapons',
        milestoneId: 'quantum_10_qubits',
        questionText:
            'Should quantum computing capabilities that can break current encryption be classified as weapons?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            { macroField: 'politicalStability', type: 'macro_delta', value: 0.02, description: 'Slows proliferation' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Use may be made illegal' },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slows quantum development'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Strong incentives for quantum resistance'
            },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: 0.02,
                description: 'Accelerates quantum resistance'
            }
        ],
        consequenceYes: 'Their use may be made illegal. Slows proliferation',
        consequenceNo: 'Strong incentives to accelerate quantum resistance in all systems',
        helpText:
            'Quantum computers may break current encryption. Treating such capability as a weapon would slow proliferation and restrict use but also slow beneficial development; not doing so accelerates both quantum and quantum-resistant security.\n\nDownstream: Affects quantum tech progress and security landscape.'
    },
    {
        id: 'quantum_treaties',
        milestoneId: 'quantum_100_qubits',
        questionText: 'Should there be international treaties governing quantum computing development?',
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slower, safer development'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.01,
                description: 'More egalitarian development'
            },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: -0.04,
                description: 'Slower quantum development'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.02,
                description: 'First nation gets advantage'
            },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: 'Arms race' },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: 0.04,
                description: 'Faster quantum development'
            }
        ],
        consequenceYes: 'Slower, safer, more egalitarian development',
        consequenceNo: 'First nation to break encryption or reach quantum supremacy has distinct advantage',
        helpText:
            'International treaties could govern who develops quantum computing and how. Coordination could make development slower and more equitable; a go-it-alone approach could create a first-mover advantage and an arms race.\n\nDownstream: Affects quantum tech progress and geopolitical balance.'
    },

    // mars_landing
    {
        id: 'terraforming',
        milestoneId: 'mars_landing',
        questionText: 'Should we terraform Mars (or other bodies) even if doing so destroys potential native life?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'populationGrowthRateMultiplier',
                type: 'macro_delta',
                value: 0.01,
                description: 'Important for human diversification'
            },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: 'Ethical concerns' }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Higher risk of extinction'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.02, description: 'Human extinction risk' }
        ],
        consequenceYes: 'Important for humans to diversify away from Earth',
        consequenceNo: 'Higher risk of human extinction in the future',
        helpText:
            'Making Mars or other bodies habitable might destroy native life (e.g. microbes). The choice weighs human diversification and survival against the moral status of potential extraterrestrial life.\n\nDownstream: Affects population growth and space colonization narrative.'
    },
    {
        id: 'human_sanctity',
        milestoneId: 'mars_landing',
        questionText:
            'Is the extinction of humanity a uniquely bad outcome that justifies extreme measures to prevent?',
        baseProbability: 0.55,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Justify large sacrifices'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: -0.02, description: 'Species preservation priority' }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Collaborate with other life'
            },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.02, description: 'Humanity at risk' }
        ],
        consequenceYes: 'If all humanity at risk, make large sacrifices to preserve our species',
        consequenceNo: 'Every effort to collaborate and harmonize with other life, even if it puts humanity at risk',
        helpText:
            'How much weight to give human survival relative to other values? Prioritizing it justifies extreme measures to prevent extinction; deprioritizing it opens the door to sacrificing human interests for other life or principles.\n\nDownstream: Shapes how extinction and alien-contact events are framed.'
    },
    {
        id: 'celestial_ownership',
        milestoneId: 'mars_landing',
        questionText: 'Should celestial bodies be ownable by nations, corporations, or individuals?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.02,
                description: 'Strong ownership incentives'
            },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'May lead to conflict and wars'
            }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: 'Slows exploration' },
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Conflict inevitable eventually'
            }
        ],
        consequenceYes: 'Accelerates space exploration. May lead to conflict and wars',
        consequenceNo: 'Slows exploration. Still likely leads to conflict inevitably',
        helpText:
            'Mining and settlement create pressure to assign ownership of moons, asteroids, and planets. Allowing it could accelerate exploration and investment but spark conflict; common heritage could slow development but reduce territorial disputes.\n\nDownstream: Affects space economy and colonization incentives.'
    },
    {
        id: 'broadcast_presence',
        milestoneId: 'mars_landing',
        questionText: 'Should we actively broadcast our presence to potential extraterrestrial civilizations?',
        baseProbability: 0.35,
        requirements: [],
        effectsYes: [
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.05,
                description: 'Increased likelihood of alien contact'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Good if aliens friendly' }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Reduced likelihood of contact'
            }
        ],
        consequenceYes: 'Increased likelihood of alien contact. Good if friendly, very bad if not',
        consequenceNo: 'Reduced likelihood of alien contact',
        helpText:
            'Deliberately broadcasting our presence could attract friendly civilizations or hostile ones. The "great filter" and Fermi paradox make the outcome uncertain; the decision is whether to take the risk of contact.\n\nDownstream: Can affect event probabilities and fear-driven outcomes.'
    },
    {
        id: 'planetary_governance',
        milestoneId: 'mars_colony',
        questionText: "If humans settle other worlds, must they remain subject to Earth's legal systems?",
        baseProbability: 0.45,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'High probability of revolution'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.01,
                description: 'Very hard to maintain governance'
            },
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.005,
                description: 'Worlds have own governance'
            }
        ],
        consequenceYes: 'May work initially, but high probability of revolution (like American revolution)',
        consequenceNo: 'Worlds so far away that maintaining governance is very hard. They should have their own',
        helpText:
            'Colonies far from Earth will strain any single legal framework. Extending Earth law could preserve order initially but may fuel revolution (as with colonies historically); local governance could be more practical but harder to control.\n\nDownstream: Affects stability and space-colony narrative.'
    },
    {
        id: 'protect_microbial_life',
        milestoneId: 'mars_terraforming',
        questionText:
            'If we discover microbial life elsewhere, should we be obligated to protect it even at great cost?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.005,
                description: 'If benign, research advances'
            },
            {
                macroField: 'fearIndex',
                type: 'macro_delta',
                value: 0.02,
                description: 'If malignant, catastrophic result possible'
            }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: -0.01,
                description: 'Space exploration slower and more cautious'
            }
        ],
        consequenceYes: 'If benign, learn and research advances. If malignant, possible catastrophic result',
        consequenceNo: 'Space exploration slower and more cautious',
        helpText:
            'Discovery of microbial life elsewhere forces a stance on its moral status and our obligations. Benign life could advance research; malignant or invasive life could pose existential risk. The answer shapes how we explore and exploit space.\n\nDownstream: Affects space exploration pace and risk events.'
    },
    {
        id: 'alien_unified_response',
        milestoneId: 'mars_terraforming',
        questionText: 'If we encounter intelligent alien life, should humanity present a unified response?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.01,
                description: 'Outcome depends on alien goals'
            }
        ],
        effectsNo: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Aliens may side with one nation'
            }
        ],
        consequenceYes: 'We can try. Outcome depends on goals and ability of the alien',
        consequenceNo: 'Aliens may side with one nation over another based on interaction',
        helpText:
            'First contact would test human coordination. A single voice could reduce the chance of aliens playing nations off each other; multiple voices might allow flexibility and competition for alliance.\n\nDownstream: Shapes first-contact and geopolitical event outcomes.'
    },
    {
        id: 'genetic_planet_survival',
        milestoneId: 'mars_terraforming',
        questionText: 'Is it ethical to genetically modify humans to survive in space or on other planets?',
        baseProbability: 0.55,
        requirements: [{ decisionId: 'genetic_capabilities', value: 'yes' }],
        effectsYes: [
            {
                macroField: 'populationGrowthRateMultiplier',
                type: 'macro_delta',
                value: 0.005,
                description: 'Faster colonization'
            },
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 1, description: 'Space-adapted humans' }
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower colonization' }
        ],
        consequenceYes: 'Faster settlement of other worlds',
        consequenceNo: 'Slower colonization',
        helpText:
            'Surviving long-term in space or on other planets may require genetic modification. Modifying humans for off-Earth environments could accelerate colonization but raises ethical questions about altering the human form for a new niche.\n\nDownstream: Only if genetic capabilities was approved. Affects space settlement pace.'
    },
    {
        id: 'off_earth_humans',
        milestoneId: 'mars_terraforming',
        questionText: 'Should humans born off-Earth be considered a new legal category?',
        baseProbability: 0.4,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: -0.02,
                description: 'Leads to inequality, social unrest'
            },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Primacy of Earth' }
        ],
        effectsNo: [
            {
                macroField: 'gdpGrowthRate',
                type: 'macro_delta',
                value: 0.01,
                description: 'Stronger incentive for colonization'
            }
        ],
        consequenceYes: 'Leads to inequality, social unrest, primacy of Earth',
        consequenceNo: 'Stronger incentive for colonization',
        helpText:
            'Humans born off-Earth may differ in physiology, culture, and interests. Treating them as a distinct legal category could acknowledge that difference but also create inequality and unrest; treating them the same could strengthen colonization incentives.\n\nDownstream: Affects space colonization incentives and stability.'
    }
];
