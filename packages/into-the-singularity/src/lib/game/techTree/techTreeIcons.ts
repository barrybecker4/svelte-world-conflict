// Icon mapping for tech milestones
// Maps milestone IDs and categories to lucide-svelte icon names

import type { TechCategory } from './techTreeMilestones';

export type LucideIconName =
    | 'Brain'
    | 'Cpu'
    | 'Sparkles'
    | 'Bot'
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
    | 'Infinity'
    | 'Layers'
    | 'Sun'
    | 'Recycle'
    | 'Box'
    | 'Shield'
    | 'Hammer'
    | 'Magnet'
    | 'Factory'
    | 'Gem'
    | 'Hand';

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
    transcontinental_hyperloop: 'Factory',

    // Energy
    fusion_net_gain: 'Zap',
    fusion_10_percent: 'Battery',
    fusion_40_percent: 'Battery',
    energy_free: 'Flame',

    // Materials
    graphene_industrial: 'Layers',
    perovskite_solar_commercial: 'Sun',
    solid_state_batteries_sustainable: 'Battery',
    advanced_recycling_circularity: 'Recycle',
    structural_steel_3d_printed: 'Box',
    metamaterials_protection: 'Shield',
    self_healing_infrastructure: 'Hammer',
    electronic_skin_tissue: 'Hand',
    fusion_commercial_magnets: 'Magnet',
    room_temperature_superconductor: 'Zap',
    molecular_machines: 'Atom',
    molecular_manufacturing: 'Factory',
    manufacturing_4d: 'Gem',
    atmospheric_cleaners: 'Recycle',
    biodegradable_polymers: 'Recycle',

    // Biotech
    gene_editing_diseases: 'Dna',
    cancer_cured: 'Heart',
    all_disease_cured: 'Heart',
    aging_halted: 'Activity',
    immortality: 'Infinity',
    fusion_powered_farm_towers: 'Factory',
    nanobot_repair: 'Atom',
    human_engineering_for_colonization: 'Dna',

    // Neurotech
    consumer_bci: 'Headphones',
    cognitive_enhancement: 'Brain',
    memory_expansion: 'MemoryStick',
    consciousness_upload: 'Upload',
    neural_piloting: 'Brain',
    ancestral_memory_neural_transfer: 'MemoryStick',

    // Quantum
    quantum_1000_qubits: 'Atom',
    quantum_100k_qubits: 'Atom',
    quantum_supremacy: 'Atom',
    quantum_billion: 'Atom',
    organism_teleportation: 'Atom',

    // Space
    mars_landing: 'Rocket',
    mars_colony: 'Rocket',
    mars_terraforming: 'Globe',
    interstellar: 'Rocket',
    orbital_shipyard: 'Factory',
    earth_space_elevator: 'Globe',
    asteroid_mining: 'Gem',
    oneill_cylinder: 'Globe',
    undersea_city: 'Globe',
    city_on_moon: 'Rocket',
    orbital_ring: 'Globe',
    skyborne_megacities: 'Globe',
    cryogenic_space_missions: 'Rocket',
    colony_on_titan: 'Rocket',
    mars_terraforming_complete: 'Globe',
    asteroid_defense_network: 'Shield',
    wormhole_transport: 'Atom',
    mars_civilization: 'Globe'
};

// Fallback icons by category
export const CATEGORY_ICONS: Record<TechCategory, LucideIconName> = {
    ai: 'Brain',
    robotics: 'Bot',
    energy: 'Zap',
    materials: 'Layers',
    biotech: 'Dna',
    neurotech: 'Headphones',
    quantum: 'Atom',
    space: 'Rocket'
};

/**
 * Get icon name for a milestone
 */
export function getMilestoneIcon(milestoneId: string, category: TechCategory): LucideIconName {
    return MILESTONE_ICONS[milestoneId] || CATEGORY_ICONS[category];
}
