// Policy question catalog - ethical and political decisions tied to tech milestones

import type { PolicyQuestion } from '../types/policy';

export const POLICY_QUESTIONS: PolicyQuestion[] = [
    // ai_workers_viable
    {
        id: 'ai_own_property',
        milestoneId: 'ai_workers_viable',
        questionText: 'Should AI agents be able to own property?',
        baseProbability: 0.5,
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
                value: 10,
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
        consequenceNo: 'Slower, more cautious growth of AI'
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
        consequenceNo: 'Risk of AI discontent. Slow growth in the economy'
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
        consequenceNo: 'Slower, but more cautious advancement of regulation and economy'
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
        consequenceNo: 'AIs are faster to integrate into society with other humans'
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
        consequenceNo: 'Healthcare, military, and law do not change as fast; less risk of AI mistakes on a large scale'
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
        consequenceNo: 'Faster AI development and economic growth, but also greater risk of rogue AI causing harm'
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
        consequenceNo: 'AI development is faster, but greater risks of AI killing or enslaving humanity'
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
        consequenceNo: 'Wars increasingly waged by robots. Slightly higher risk of robots exterminating humans'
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
        consequenceNo: 'Slows integration of robots into society. More distrust of robots'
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
        consequenceNo: 'More inequality. Company shareholders get massive wealth. Wealth increases faster'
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
        consequenceNo: 'Corporate tax rates increased; money distributed via Universal Basic Income'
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
        consequenceNo: 'Status quo'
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
        consequenceNo: 'Slows integration of robots into society'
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
        consequenceNo: 'Potential for robot dissatisfaction and protest'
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
        consequenceNo: 'Slower development of robots, more robot safety guardrails'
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
        consequenceNo: 'More inequality between nations. Slower to solve climate change'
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
        consequenceNo: 'Developing nations catch up faster. Greater global economic activity'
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
        consequenceNo: 'Slightly higher energy costs'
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
        consequenceNo: 'Humans stay as they are. Somewhat slower technological advancement'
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
        consequenceNo: 'Humans evolve slower'
    } /* keep these for later
    {
        id: 'grow_organs',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Is it acceptable to grow human organs in non-human hosts?',
        baseProbability: 0.6,
        requirements: [],
        effectsYes: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 3, description: 'Faster biotech progress' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster curing of diseases' },
            { macroField: 'techProgressMultiplier_biotech', type: 'macro_delta', value: 0.02, description: 'Faster biotech progress' },
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Slower progress' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'More cautious progress' },
            { macroField: 'techProgressMultiplier_biotech', type: 'macro_delta', value: -0.02, description: 'Slower biotech progress' },
        ],
        consequenceYes: 'Faster biotech progress. Faster progress to curing diseases and life extension',
        consequenceNo: 'Slower, more cautious progress',
    },
    {
        id: 'artificial_wombs',
        milestoneId: 'gene_editing_diseases',
        questionText: 'Should we permit the creation of artificial wombs to gestate humans?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Faster biotech progress' },
            { macroField: 'populationGrowthRateMultiplier', type: 'macro_delta', value: 0.01, description: 'Helps populate other planets' },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: 'Many religious groups upset by the prospect' },
            { macroField: 'techProgressMultiplier_biotech', type: 'macro_delta', value: 0.02, description: 'Faster biotech progress' },
        ],
        effectsNo: [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'Slower biotech progress' },
            { macroField: 'techProgressMultiplier_biotech', type: 'macro_delta', value: -0.02, description: 'Slower biotech progress' },
        ],
        consequenceYes: 'Faster biotech progress. Helps with populating other planets or repopulation on Earth',
        consequenceNo: 'Slower, more cautious biotech progress',
    },*/,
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
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Slower progress' },
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.005, description: 'More cautious progress' }
        ],
        consequenceYes:
            'Faster progress toward curing all disease. Possible unintended consequences. More elderly people',
        consequenceNo: 'Slower, more cautious progress'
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
        consequenceNo: 'Humans evolve slower'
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
        consequenceNo: 'Humans evolve slower'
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
            }
        ],
        effectsNo: [
            { macroField: 'lifeExpectancy', type: 'macro_delta', value: 0.5, description: 'Rate of increase slows' }
        ],
        consequenceYes: 'Path toward longevity escape velocity. Social and economic consequences for more elderly',
        consequenceNo: 'Rate at which life expectancy increases slows'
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
        consequenceNo: 'Inequality as those with access accumulate even more wealth'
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
        consequenceNo: 'Slower, safer human evolution'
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
        consequenceNo: 'Status quo, slower BCI progress'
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
        consequenceNo: 'Slower, more cautious progress'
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
        consequenceNo: 'Status quo'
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
        consequenceNo: 'The uploaded entity is distinct and may not have the same rights'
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
        consequenceNo: 'Strong incentives to accelerate quantum resistance in all systems'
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
        consequenceNo: 'First nation to break encryption or reach quantum supremacy has distinct advantage'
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
        consequenceNo: 'Higher risk of human extinction in the future'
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
        consequenceNo: 'Every effort to collaborate and harmonize with other life, even if it puts humanity at risk'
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
        consequenceNo: 'Slows exploration. Still likely leads to conflict inevitably'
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
        consequenceNo: 'Reduced likelihood of alien contact'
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
        consequenceNo: 'Worlds so far away that maintaining governance is very hard. They should have their own'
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
        consequenceNo: 'Space exploration slower and more cautious'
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
        consequenceNo: 'Aliens may side with one nation over another based on interaction'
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
        consequenceNo: 'Slower colonization'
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
        consequenceNo: 'Stronger incentive for colonization'
    }
];

/**
 * Get policy questions for a milestone that have met their dependency requirements
 */
export function getPolicyQuestionsForMilestone(
    milestoneId: string,
    policyDecisions: Map<string, { outcome: 'yes' | 'no' }>
): PolicyQuestion[] {
    return POLICY_QUESTIONS.filter(q => {
        if (q.milestoneId !== milestoneId) return false;
        for (const req of q.requirements) {
            const decision = policyDecisions.get(req.decisionId);
            if (!decision || decision.outcome !== req.value) return false;
        }
        return true;
    });
}

/**
 * Get a policy question by ID
 */
export function getPolicyQuestion(id: string): PolicyQuestion | undefined {
    return POLICY_QUESTIONS.find(q => q.id === id);
}
