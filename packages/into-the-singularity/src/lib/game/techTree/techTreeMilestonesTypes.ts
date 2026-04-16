export type TechCategory =
    | 'ai'
    | 'robotics'
    | 'energy'
    | 'materials'
    | 'biotech'
    | 'neurotech'
    | 'quantum'
    | 'space';

export const TECH_CATEGORIES: TechCategory[] = [
    'ai',
    'robotics',
    'energy',
    'materials',
    'biotech',
    'neurotech',
    'quantum',
    'space'
];

/** License valuation band (replaces calendar-era heuristics). */
export type TechLicenseTier = 1 | 2 | 3;

/** Runtime does not apply these; they document UI / ramifications (capabilities follow milestone unlocks). */
export interface TechEffect {
    type: 'tam_multiply' | 'tam_collapse' | 'unlock_capability' | 'macro_change';
    target?: string;
    factor?: number;
    capability?: string;
    macroField?: string;
    macroValue?: number;
}

export interface TechMilestone {
    id: string;
    name: string;
    category: TechCategory;
    description: string;
    prerequisites: string[];
    minDaysAfterPrereq?: number;
    /** Earliest simulation day index when global progress can advance for this milestone. */
    globalProgressEarliestSimulationDay?: number;
    /** Optional config floor for effective wait after scaling/caps in pacing logic. */
    minEffectiveDaysAfterPrereq?: number;
    /** Higher = slower global progress toward this milestone (tune with computeGlobalTechImpulse constants). */
    difficulty: number;
    /** Stable tie-break for tree layout within the same dependency level. */
    displayOrder: number;
    /** Patent-style license value band. */
    licenseTier: TechLicenseTier;
    globalProgress: number;
    effects: TechEffect[];
}
