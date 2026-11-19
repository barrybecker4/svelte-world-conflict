import type { Industry } from '#lib/game/types.js';

export const INDUSTRY_MILESTONE_ORDER: Partial<Record<Industry, string[]>> = {
    ai_ml: ['advanced_llms', 'ai_workers_viable', 'multimodal_agents', 'proto_agi', 'agi'],
    robotics: ['humanoid_prototype', 'humanoid_1_per_1000', 'humanoid_1_per_100'],
    biotech: ['gene_editing_diseases', 'cancer_cured', 'all_disease_cured', 'aging_halted'],
    energy: ['fusion_commercial_magnets', 'fusion_net_gain', 'fusion_10_percent', 'fusion_40_percent'],
    finance: ['digital_payments'],
    semiconductors: ['advanced_chips', 'graphene_industrial', 'quantum_1000_qubits'],
    consumer_tech: ['mobile_apps'],
    defense: ['defense_contracts']
};
