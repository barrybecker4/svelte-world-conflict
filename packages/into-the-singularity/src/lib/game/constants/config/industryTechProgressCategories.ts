import type { Industry } from '../../types/core';
import type { TechCategory } from '../../techTree/techTreeMilestonesTypes';

/**
 * Tech progress multiplier categories surfaced on the company “macro drivers” strip.
 * Each industry lists 2–4 categories most relevant to how players reason about that firm.
 */
export const INDUSTRY_TECH_PROGRESS_CATEGORIES: Record<Industry, TechCategory[]> = {
    ai_ml: ['ai', 'robotics', 'neurotech'],
    robotics: ['robotics', 'ai', 'materials'],
    biotech: ['biotech', 'neurotech'],
    energy: ['energy', 'materials', 'space'],
    finance: ['ai', 'quantum'],
    semiconductors: ['ai', 'quantum', 'materials'],
    consumer_tech: ['ai', 'robotics'],
    defense: ['space', 'ai', 'materials']
};
