export type TechCategory = 'ai' | 'robotics' | 'energy' | 'biotech' | 'neurotech' | 'quantum' | 'space';

export const TECH_CATEGORIES: TechCategory[] = ['ai', 'robotics', 'energy', 'biotech', 'neurotech', 'quantum', 'space'];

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
    baseUnlockYear: number;
    variance: number;
    globalProgress: number;
    effects: TechEffect[];
}
