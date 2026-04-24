// Patent catalog data - predefined patents per industry

import type { Industry } from '../types';

export interface Patent {
    id: string;
    name: string;
    industry: Industry;
    description: string;
    strength: number;
    licenseeIndustries: Industry[];
}

const AI_ML_PATENTS: Patent[] = [
    {
        id: 'ai_ml_transformer',
        name: 'Transformer Architecture',
        industry: 'ai_ml',
        description: 'Efficient attention-based neural architecture',
        strength: 2,
        licenseeIndustries: ['robotics', 'consumer_tech', 'finance']
    },
    {
        id: 'ai_ml_rl_control',
        name: 'Reinforcement Learning for Control',
        industry: 'ai_ml',
        description: 'RL algorithms for autonomous systems',
        strength: 3,
        licenseeIndustries: ['robotics', 'defense', 'consumer_tech']
    },
    {
        id: 'ai_ml_efficient_inference',
        name: 'Efficient Inference Engine',
        industry: 'ai_ml',
        description: 'Edge deployment and low-latency inference',
        strength: 2,
        licenseeIndustries: ['semiconductors', 'consumer_tech', 'robotics']
    },
    {
        id: 'ai_ml_multimodal',
        name: 'Multimodal Fusion',
        industry: 'ai_ml',
        description: 'Combining vision, language, and audio models',
        strength: 4,
        licenseeIndustries: ['robotics', 'consumer_tech', 'biotech']
    },
    {
        id: 'ai_ml_agent_framework',
        name: 'Agent Framework',
        industry: 'ai_ml',
        description: 'Autonomous agent orchestration and tool use',
        strength: 5,
        licenseeIndustries: ['finance', 'consumer_tech', 'defense']
    },
    {
        id: 'ai_ml_foundation_models',
        name: 'Foundation Model Scaling',
        industry: 'ai_ml',
        description: 'Efficient pretraining at scale',
        strength: 4,
        licenseeIndustries: ['consumer_tech', 'finance', 'defense']
    },
    {
        id: 'ai_ml_safety_alignment',
        name: 'Safety and Alignment',
        industry: 'ai_ml',
        description: 'Value alignment and robust oversight',
        strength: 5,
        licenseeIndustries: ['defense', 'finance', 'biotech']
    },
    {
        id: 'ai_ml_neuromorphic',
        name: 'Neuromorphic Acceleration',
        industry: 'ai_ml',
        description: 'Sparse, event-driven inference hardware and training',
        strength: 4,
        licenseeIndustries: ['semiconductors', 'robotics', 'defense']
    },
    {
        id: 'ai_ml_synthetic_data',
        name: 'Synthetic Data Pipelines',
        industry: 'ai_ml',
        description: 'High-fidelity labeled data generation and domain randomization',
        strength: 3,
        licenseeIndustries: ['robotics', 'defense', 'biotech']
    },
    {
        id: 'ai_ml_federated_orchestration',
        name: 'Federated Learning Orchestration',
        industry: 'ai_ml',
        description: 'Secure aggregation and policy across distributed clients',
        strength: 4,
        licenseeIndustries: ['finance', 'consumer_tech', 'biotech']
    }
];

const ROBOTICS_PATENTS: Patent[] = [
    {
        id: 'robotics_manipulation',
        name: 'Precision Manipulation',
        industry: 'robotics',
        description: 'Fine motor control for assembly and handling',
        strength: 2,
        licenseeIndustries: ['semiconductors', 'biotech', 'consumer_tech']
    },
    {
        id: 'robotics_navigation',
        name: 'Autonomous Navigation',
        industry: 'robotics',
        description: 'SLAM and path planning for mobile robots',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'defense', 'consumer_tech']
    },
    {
        id: 'robotics_sensors',
        name: 'Sensor Fusion Suite',
        industry: 'robotics',
        description: 'Lidar, vision, and tactile sensor integration',
        strength: 2,
        licenseeIndustries: ['ai_ml', 'defense', 'semiconductors']
    },
    {
        id: 'robotics_humanoid',
        name: 'Humanoid Actuation',
        industry: 'robotics',
        description: 'Compact actuators for human-like motion',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'defense']
    },
    {
        id: 'robotics_safety',
        name: 'Safe Human-Robot Interaction',
        industry: 'robotics',
        description: 'Collision detection and compliant control',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'biotech']
    },
    {
        id: 'robotics_warehouse',
        name: 'Warehouse Automation',
        industry: 'robotics',
        description: 'High-throughput picking and sorting',
        strength: 3,
        licenseeIndustries: ['consumer_tech', 'semiconductors', 'ai_ml']
    },
    {
        id: 'robotics_soft',
        name: 'Soft Robotics',
        industry: 'robotics',
        description: 'Compliant and adaptive grasping',
        strength: 4,
        licenseeIndustries: ['biotech', 'consumer_tech', 'defense']
    },
    {
        id: 'robotics_microassembly',
        name: 'Microscale Assembly',
        industry: 'robotics',
        description: 'Sub-millimeter parts handling and micro-grippers',
        strength: 4,
        licenseeIndustries: ['semiconductors', 'biotech', 'consumer_tech']
    },
    {
        id: 'robotics_cobots',
        name: 'Collaborative Robotics',
        industry: 'robotics',
        description: 'Force-limited arms and shared workspaces with humans',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'defense']
    },
    {
        id: 'robotics_swarm_coord',
        name: 'Swarm Coordination',
        industry: 'robotics',
        description: 'Distributed task allocation for many small agents',
        strength: 5,
        licenseeIndustries: ['defense', 'energy', 'ai_ml']
    }
];

const BIOTECH_PATENTS: Patent[] = [
    {
        id: 'biotech_crispr',
        name: 'CRISPR Delivery',
        industry: 'biotech',
        description: 'Efficient gene editing delivery vectors',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'energy']
    },
    {
        id: 'biotech_synthesis',
        name: 'Synthetic Biology Platform',
        industry: 'biotech',
        description: 'Metabolic pathway design and optimization',
        strength: 4,
        licenseeIndustries: ['energy', 'consumer_tech']
    },
    {
        id: 'biotech_imaging',
        name: 'Biological Imaging',
        industry: 'biotech',
        description: 'High-resolution cellular imaging',
        strength: 2,
        licenseeIndustries: ['ai_ml', 'consumer_tech']
    },
    {
        id: 'biotech_therapeutics',
        name: 'Therapeutic Discovery',
        industry: 'biotech',
        description: 'AI-assisted drug discovery pipeline',
        strength: 5,
        licenseeIndustries: ['ai_ml', 'finance']
    },
    {
        id: 'biotech_diagnostics',
        name: 'Rapid Diagnostics',
        industry: 'biotech',
        description: 'Point-of-care molecular testing',
        strength: 3,
        licenseeIndustries: ['consumer_tech', 'ai_ml']
    },
    {
        id: 'biotech_biomanufacturing',
        name: 'Biomanufacturing',
        industry: 'biotech',
        description: 'Cell-free and fermentation scale-up',
        strength: 4,
        licenseeIndustries: ['energy', 'consumer_tech', 'ai_ml']
    },
    {
        id: 'biotech_longevity',
        name: 'Longevity Biomarkers',
        industry: 'biotech',
        description: 'Aging and healthspan metrics',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'finance', 'consumer_tech']
    },
    {
        id: 'biotech_protein_design',
        name: 'Computational Protein Design',
        industry: 'biotech',
        description: 'De novo folding and binder design for therapeutics',
        strength: 5,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'semiconductors']
    },
    {
        id: 'biotech_biosensors',
        name: 'Continuous Biosensors',
        industry: 'biotech',
        description: 'Wearable and implantable analyte monitoring',
        strength: 3,
        licenseeIndustries: ['consumer_tech', 'ai_ml', 'energy']
    },
    {
        id: 'biotech_stem_cell',
        name: 'Stem Cell Manufacturing',
        industry: 'biotech',
        description: 'Reproducible differentiation and GMP scale-up',
        strength: 4,
        licenseeIndustries: ['robotics', 'consumer_tech', 'defense']
    }
];

const ENERGY_PATENTS: Patent[] = [
    {
        id: 'energy_storage',
        name: 'Advanced Battery Chemistry',
        industry: 'energy',
        description: 'High-density solid-state storage',
        strength: 4,
        licenseeIndustries: ['consumer_tech', 'robotics', 'defense']
    },
    {
        id: 'energy_grid',
        name: 'Grid Optimization',
        industry: 'energy',
        description: 'AI-driven load balancing and renewables integration',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'finance', 'semiconductors']
    },
    {
        id: 'energy_solar',
        name: 'Next-Gen Solar',
        industry: 'energy',
        description: 'Perovskite and tandem cell technology',
        strength: 3,
        licenseeIndustries: ['semiconductors', 'consumer_tech']
    },
    {
        id: 'energy_fusion',
        name: 'Fusion Containment',
        industry: 'energy',
        description: 'Magnetic confinement techniques',
        strength: 5,
        licenseeIndustries: ['defense', 'semiconductors']
    },
    {
        id: 'energy_hydrogen',
        name: 'Hydrogen Production',
        industry: 'energy',
        description: 'Electrolyzer efficiency and scale',
        strength: 3,
        licenseeIndustries: ['biotech', 'defense']
    },
    {
        id: 'energy_carbon_capture',
        name: 'Carbon Capture',
        industry: 'energy',
        description: 'Direct air and point-source capture',
        strength: 4,
        licenseeIndustries: ['defense', 'biotech', 'semiconductors']
    },
    {
        id: 'energy_smart_grid',
        name: 'Smart Grid Communications',
        industry: 'energy',
        description: 'Real-time demand response and DER orchestration',
        strength: 3,
        licenseeIndustries: ['finance', 'consumer_tech', 'ai_ml']
    },
    {
        id: 'energy_geothermal',
        name: 'Deep Geothermal',
        industry: 'energy',
        description: 'Closed-loop drilling and heat extraction at depth',
        strength: 4,
        licenseeIndustries: ['defense', 'robotics', 'semiconductors']
    },
    {
        id: 'energy_smr',
        name: 'Small Modular Reactors',
        industry: 'energy',
        description: 'Factory-built nuclear power units and siting',
        strength: 5,
        licenseeIndustries: ['defense', 'finance', 'semiconductors']
    },
    {
        id: 'energy_islanded_microgrids',
        name: 'Islanded Microgrids',
        industry: 'energy',
        description: 'Black-start capable local grids and storage arbitration',
        strength: 3,
        licenseeIndustries: ['defense', 'robotics', 'consumer_tech']
    }
];

const FINANCE_PATENTS: Patent[] = [
    {
        id: 'finance_ledger',
        name: 'Distributed Ledger',
        industry: 'finance',
        description: 'Consensus and settlement protocols',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'defense']
    },
    {
        id: 'finance_risk',
        name: 'Risk Modeling',
        industry: 'finance',
        description: 'Real-time portfolio and systemic risk',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'energy']
    },
    {
        id: 'finance_payments',
        name: 'Instant Payments',
        industry: 'finance',
        description: 'Cross-border settlement infrastructure',
        strength: 2,
        licenseeIndustries: ['consumer_tech', 'ai_ml']
    },
    {
        id: 'finance_fraud',
        name: 'Fraud Detection',
        industry: 'finance',
        description: 'Behavioral and network analysis',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech']
    },
    {
        id: 'finance_quant',
        name: 'Quantitative Strategies',
        industry: 'finance',
        description: 'Algorithmic trading and execution',
        strength: 5,
        licenseeIndustries: ['ai_ml', 'semiconductors']
    },
    {
        id: 'finance_custody',
        name: 'Digital Asset Custody',
        industry: 'finance',
        description: 'Secure multi-party custody and settlement',
        strength: 4,
        licenseeIndustries: ['consumer_tech', 'defense', 'ai_ml']
    },
    {
        id: 'finance_regtech',
        name: 'Regulatory Compliance',
        industry: 'finance',
        description: 'Automated reporting and risk controls',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech']
    },
    {
        id: 'finance_tokenized_securities',
        name: 'Tokenized Securities',
        industry: 'finance',
        description: 'Programmable ownership and T+0 settlement',
        strength: 4,
        licenseeIndustries: ['energy', 'consumer_tech', 'defense']
    },
    {
        id: 'finance_open_banking',
        name: 'Open Banking Fabric',
        industry: 'finance',
        description: 'Consent, APIs, and secure account aggregation',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'semiconductors']
    },
    {
        id: 'finance_climate_risk',
        name: 'Climate Risk Pricing',
        industry: 'finance',
        description: 'Physical and transition risk models for credit and insurance',
        strength: 4,
        licenseeIndustries: ['energy', 'ai_ml', 'defense']
    }
];

const SEMICONDUCTORS_PATENTS: Patent[] = [
    {
        id: 'semiconductors_3d',
        name: '3D Stacking',
        industry: 'semiconductors',
        description: 'Vertical chip integration',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'defense']
    },
    {
        id: 'semiconductors_euv',
        name: 'EUV Lithography',
        industry: 'semiconductors',
        description: 'Extreme ultraviolet patterning',
        strength: 5,
        licenseeIndustries: ['energy', 'defense', 'biotech']
    },
    {
        id: 'semiconductors_packaging',
        name: 'Advanced Packaging',
        industry: 'semiconductors',
        description: 'Chiplet and heterogenous integration',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'consumer_tech', 'robotics']
    },
    {
        id: 'semiconductors_memory',
        name: 'Novel Memory',
        industry: 'semiconductors',
        description: 'MRAM and resistive memory',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'consumer_tech']
    },
    {
        id: 'semiconductors_power',
        name: 'Power Efficiency',
        industry: 'semiconductors',
        description: 'Low-power design for edge AI',
        strength: 3,
        licenseeIndustries: ['energy', 'consumer_tech', 'robotics']
    },
    {
        id: 'semiconductors_analog',
        name: 'Analog-Mixed Signal',
        industry: 'semiconductors',
        description: 'High-precision analog and RF',
        strength: 4,
        licenseeIndustries: ['defense', 'consumer_tech', 'energy']
    },
    {
        id: 'semiconductors_quantum',
        name: 'Quantum Computing Hardware',
        industry: 'semiconductors',
        description: 'Qubit coherence and error correction',
        strength: 5,
        licenseeIndustries: ['ai_ml', 'finance', 'defense']
    },
    {
        id: 'semiconductors_silicon_photonics',
        name: 'Silicon Photonics',
        industry: 'semiconductors',
        description: 'On-chip optical interconnects and transceivers',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'energy', 'consumer_tech']
    },
    {
        id: 'semiconductors_monolithic_3d',
        name: 'Monolithic 3D Logic',
        industry: 'semiconductors',
        description: 'Device layers and vertical routing on one wafer',
        strength: 5,
        licenseeIndustries: ['robotics', 'defense', 'biotech']
    },
    {
        id: 'semiconductors_emi_mitigation',
        name: 'EMI Mitigation',
        industry: 'semiconductors',
        description: 'Package and substrate shielding for dense RF and AI accelerators',
        strength: 3,
        licenseeIndustries: ['defense', 'consumer_tech', 'energy']
    }
];

const CONSUMER_TECH_PATENTS: Patent[] = [
    {
        id: 'consumer_ux',
        name: 'Adaptive UX',
        industry: 'consumer_tech',
        description: 'Personalization and accessibility',
        strength: 2,
        licenseeIndustries: ['ai_ml', 'finance']
    },
    {
        id: 'consumer_iot',
        name: 'IoT Protocols',
        industry: 'consumer_tech',
        description: 'Low-power mesh networking',
        strength: 3,
        licenseeIndustries: ['energy', 'robotics', 'semiconductors']
    },
    {
        id: 'consumer_ar',
        name: 'AR Rendering',
        industry: 'consumer_tech',
        description: 'Real-time spatial computing',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'defense', 'semiconductors']
    },
    {
        id: 'consumer_privacy',
        name: 'Privacy-Preserving ML',
        industry: 'consumer_tech',
        description: 'On-device and federated learning',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'finance', 'biotech']
    },
    {
        id: 'consumer_content',
        name: 'Content Synthesis',
        industry: 'consumer_tech',
        description: 'Multimodal generation pipelines',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'finance']
    },
    {
        id: 'consumer_voice',
        name: 'Voice and Dialogue',
        industry: 'consumer_tech',
        description: 'Natural conversation and TTS',
        strength: 3,
        licenseeIndustries: ['ai_ml', 'finance', 'defense']
    },
    {
        id: 'consumer_recommendation',
        name: 'Recommendation Systems',
        industry: 'consumer_tech',
        description: 'Personalization and discovery at scale',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'finance']
    },
    {
        id: 'consumer_wearable_health',
        name: 'Wearable Health Sensing',
        industry: 'consumer_tech',
        description: 'Multi-modal vitals, recovery metrics, and edge analytics',
        strength: 3,
        licenseeIndustries: ['biotech', 'ai_ml', 'semiconductors']
    },
    {
        id: 'consumer_display_microled',
        name: 'MicroLED Displays',
        industry: 'consumer_tech',
        description: 'Transfer, yield, and color calibration for mass production',
        strength: 4,
        licenseeIndustries: ['semiconductors', 'defense', 'robotics']
    },
    {
        id: 'consumer_haptics',
        name: 'Advanced Haptics',
        industry: 'consumer_tech',
        description: 'Wideband tactile feedback and surface actuation',
        strength: 3,
        licenseeIndustries: ['robotics', 'defense', 'ai_ml']
    }
];

const DEFENSE_PATENTS: Patent[] = [
    {
        id: 'defense_autonomy',
        name: 'Autonomous Systems',
        industry: 'defense',
        description: 'Swarm and drone coordination',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'robotics']
    },
    {
        id: 'defense_cyber',
        name: 'Cyber Resilience',
        industry: 'defense',
        description: 'Hardened systems and intrusion detection',
        strength: 3,
        licenseeIndustries: ['finance', 'consumer_tech', 'semiconductors']
    },
    {
        id: 'defense_sensors',
        name: 'Surveillance Sensing',
        industry: 'defense',
        description: 'Long-range detection and tracking',
        strength: 4,
        licenseeIndustries: ['robotics', 'energy', 'semiconductors']
    },
    {
        id: 'defense_materials',
        name: 'Advanced Materials',
        industry: 'defense',
        description: 'Stealth and structural composites',
        strength: 3,
        licenseeIndustries: ['energy', 'consumer_tech']
    },
    {
        id: 'defense_simulation',
        name: 'Battlefield Simulation',
        industry: 'defense',
        description: 'Large-scale scenario modeling',
        strength: 5,
        licenseeIndustries: ['ai_ml', 'finance']
    },
    {
        id: 'defense_ew',
        name: 'Electronic Warfare',
        industry: 'defense',
        description: 'Jamming and countermeasures',
        strength: 4,
        licenseeIndustries: ['semiconductors', 'ai_ml', 'robotics']
    },
    {
        id: 'defense_resilience',
        name: 'Supply Chain Resilience',
        industry: 'defense',
        description: 'Critical component redundancy and sourcing',
        strength: 3,
        licenseeIndustries: ['semiconductors', 'energy', 'consumer_tech']
    },
    {
        id: 'defense_directed_energy',
        name: 'Directed Energy Systems',
        industry: 'defense',
        description: 'High-power laser thermal management and target tracking',
        strength: 5,
        licenseeIndustries: ['energy', 'semiconductors', 'robotics']
    },
    {
        id: 'defense_space_domain',
        name: 'Space Domain Awareness',
        industry: 'defense',
        description: 'Orbit tracking, debris, and cislunar object cataloging',
        strength: 4,
        licenseeIndustries: ['ai_ml', 'finance', 'semiconductors']
    },
    {
        id: 'defense_logistics_autonomy',
        name: 'Autonomous Military Logistics',
        industry: 'defense',
        description: 'Convoy planning, resupply UGVs, and contested route optimization',
        strength: 4,
        licenseeIndustries: ['robotics', 'energy', 'ai_ml']
    }
];

export const PATENTS_BY_INDUSTRY: Record<Industry, Patent[]> = {
    ai_ml: AI_ML_PATENTS,
    robotics: ROBOTICS_PATENTS,
    biotech: BIOTECH_PATENTS,
    energy: ENERGY_PATENTS,
    finance: FINANCE_PATENTS,
    semiconductors: SEMICONDUCTORS_PATENTS,
    consumer_tech: CONSUMER_TECH_PATENTS,
    defense: DEFENSE_PATENTS
};
