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
    /** Higher = slower global progress toward this milestone (tune with computeGlobalTechImpulse constants). */
    difficulty: number;
    /**
     * Global progress stays at 0 (and achievement is blocked while at 100%) until game tickCount reaches
     * this value (one tick ≈ one simulated day). Spreads parallel trees that would otherwise unlock together.
     */
    globalProgressEarliestSimulationDay?: number;
    /** Stable tie-break for tree layout within the same dependency level. */
    displayOrder: number;
    /** Patent-style license value band. */
    licenseTier: TechLicenseTier;
    globalProgress: number;
    effects: TechEffect[];
}
