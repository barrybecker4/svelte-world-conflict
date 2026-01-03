// Icon mapping for tech milestones
// Maps milestone IDs and categories to lucide-svelte icon names

import type { TechCategory } from './techTree';

export type LucideIconName =
    | 'Brain'
    | 'Cpu'
    | 'Sparkles'
    | 'Bot'
    | 'Cog'
    | 'Wrench'
    | 'Zap'
    | 'Battery'
    | 'Flame'
    | 'Heart'
    | 'Dna'
    | 'Activity'
    | 'Headphones'
    | 'MemoryStick'
    | 'Upload'
    | 'Atom'
    | 'Rocket'
    | 'Globe'
    | 'DollarSign'
    | 'Users'
    | 'TrendingUp'
    | 'Target'
    | 'Shield'
    | 'Infinity';

// Map milestone IDs to specific icons
export const MILESTONE_ICONS: Record<string, LucideIconName> = {
    // AI
    advanced_llms: 'Brain',
    ai_workers_viable: 'Cpu',
    multimodal_agents: 'Sparkles',
    proto_agi: 'Brain',
    agi: 'Brain',
    asi: 'Brain',
    singularity: 'Infinity',
    
    // Robotics
    humanoid_prototype: 'Bot',
    humanoid_1_per_1000: 'Bot',
    humanoid_1_per_100: 'Bot',
    humanoid_1_per_10: 'Bot',
    humanoid_1_per_1: 'Bot',
    humanoid_100_per_1: 'Bot',
    
    // Energy
    fusion_net_gain: 'Zap',
    fusion_10_percent: 'Battery',
    fusion_40_percent: 'Battery',
    energy_free: 'Flame',
    
    // Biotech
    gene_editing_diseases: 'Dna',
    cancer_cured: 'Heart',
    all_disease_cured: 'Heart',
    aging_halted: 'Activity',
    immortality: 'Infinity',
    
    // Neurotech
    consumer_bci: 'Headphones',
    cognitive_enhancement: 'Brain',
    memory_expansion: 'MemoryStick',
    consciousness_upload: 'Upload',
    
    // Quantum
    quantum_1000_qubits: 'Atom',
    quantum_100k_qubits: 'Atom',
    quantum_supremacy: 'Atom',
    quantum_billion: 'Atom',
    
    // Space
    mars_landing: 'Rocket',
    mars_colony: 'Rocket',
    mars_terraforming: 'Globe',
    interstellar: 'Rocket',
    
    // Economic
    unemployment_8: 'TrendingUp',
    unemployment_16: 'TrendingUp',
    unemployment_32: 'TrendingUp',
    ubi_trials: 'DollarSign',
    ubi_national: 'DollarSign',
    ubi_expanded: 'DollarSign',
    post_scarcity: 'Infinity',
};

// Fallback icons by category
export const CATEGORY_ICONS: Record<TechCategory, LucideIconName> = {
    ai: 'Brain',
    robotics: 'Bot',
    energy: 'Zap',
    biotech: 'Dna',
    neurotech: 'Headphones',
    quantum: 'Atom',
    space: 'Rocket',
    economic: 'DollarSign',
};

/**
 * Get icon name for a milestone
 */
export function getMilestoneIcon(milestoneId: string, category: TechCategory): LucideIconName {
    return MILESTONE_ICONS[milestoneId] || CATEGORY_ICONS[category];
}

