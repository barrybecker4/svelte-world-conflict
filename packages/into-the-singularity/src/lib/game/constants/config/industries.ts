import type { Industry } from '#lib/game/types.js';

export interface IndustryConfig {
    name: string;
    baseTAM: number;
    baseMargin: number;
    techTreeStart: string[];
    volatility: number;
    regulatoryExposure: number;
}

export const INDUSTRIES: Record<Industry, IndustryConfig> = {
    ai_ml: {
        name: 'AI & Machine Learning',
        baseTAM: 500_000_000_000,
        baseMargin: 0.25,
        techTreeStart: ['advanced_llms'],
        volatility: 0.3,
        regulatoryExposure: 0.7
    },
    robotics: {
        name: 'Robotics & Automation',
        baseTAM: 200_000_000_000,
        baseMargin: 0.2,
        techTreeStart: ['industrial_robots'],
        volatility: 0.25,
        regulatoryExposure: 0.4
    },
    biotech: {
        name: 'Biotechnology',
        baseTAM: 800_000_000_000,
        baseMargin: 0.3,
        techTreeStart: ['gene_editing_basics'],
        volatility: 0.35,
        regulatoryExposure: 0.8
    },
    energy: {
        name: 'Energy',
        baseTAM: 3_000_000_000_000,
        baseMargin: 0.15,
        techTreeStart: ['renewables'],
        volatility: 0.2,
        regulatoryExposure: 0.6
    },
    finance: {
        name: 'Financial Services',
        baseTAM: 1_500_000_000_000,
        baseMargin: 0.22,
        techTreeStart: ['digital_payments'],
        volatility: 0.25,
        regulatoryExposure: 0.9
    },
    semiconductors: {
        name: 'Semiconductors',
        baseTAM: 600_000_000_000,
        baseMargin: 0.35,
        techTreeStart: ['advanced_chips'],
        volatility: 0.3,
        regulatoryExposure: 0.5
    },
    consumer_tech: {
        name: 'Consumer Technology',
        baseTAM: 1_000_000_000_000,
        baseMargin: 0.18,
        techTreeStart: ['mobile_apps'],
        volatility: 0.2,
        regulatoryExposure: 0.3
    },
    defense: {
        name: 'Defense & Aerospace',
        baseTAM: 400_000_000_000,
        baseMargin: 0.12,
        techTreeStart: ['defense_contracts'],
        volatility: 0.1,
        regulatoryExposure: 0.95
    }
};

export const INDUSTRY_IDS = Object.keys(INDUSTRIES) as Industry[];
