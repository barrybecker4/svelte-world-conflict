// Tech tree milestone catalog (data only)

import type { TechMilestone } from './techTreeMilestonesTypes';
import { AI_TECH_MILESTONES } from './techTreeData/ai';
import { ROBOTICS_TECH_MILESTONES } from './techTreeData/robotics';
import { ENERGY_TECH_MILESTONES } from './techTreeData/energy';
import { MATERIALS_TECH_MILESTONES } from './techTreeData/materials';
import { BIOTECH_TECH_MILESTONES } from './techTreeData/biotech';
import { NEUROTECH_TECH_MILESTONES } from './techTreeData/neurotech';
import { QUANTUM_TECH_MILESTONES } from './techTreeData/quantum';
import { SPACE_TECH_MILESTONES } from './techTreeData/space';

export const TECH_MILESTONES: TechMilestone[] = [
    ...AI_TECH_MILESTONES,
    ...ROBOTICS_TECH_MILESTONES,
    ...ENERGY_TECH_MILESTONES,
    ...MATERIALS_TECH_MILESTONES,
    ...BIOTECH_TECH_MILESTONES,
    ...NEUROTECH_TECH_MILESTONES,
    ...QUANTUM_TECH_MILESTONES,
    ...SPACE_TECH_MILESTONES
];

/** Immutable `globalProgress` from milestone data files; used when resetting / new game (see `techMilestoneCatalogSync`). */
export const TECH_MILESTONE_DATA_FILE_GLOBAL_PROGRESS: Readonly<Record<string, number>> = Object.freeze(
    Object.fromEntries(TECH_MILESTONES.map(m => [m.id, m.globalProgress]))
);
