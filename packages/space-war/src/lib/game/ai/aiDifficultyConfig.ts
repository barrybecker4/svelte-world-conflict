export interface AiDifficultyConfig {
    aimThreshold: number;
    fireThreshold: number;
    thrustChance: number;
    phaserChance: number;
    photonChance: number;
    hyperspaceChance: number;
    preferredRange: number;
}

const AI_CONFIGS: Record<'easy' | 'medium' | 'hard', AiDifficultyConfig> = {
    easy: {
        aimThreshold: 0.35,
        fireThreshold: 0.4,
        thrustChance: 0.3,
        phaserChance: 0.15,
        photonChance: 0.05,
        hyperspaceChance: 0.02,
        preferredRange: 400
    },
    medium: {
        aimThreshold: 0.2,
        fireThreshold: 0.25,
        thrustChance: 0.5,
        phaserChance: 0.25,
        photonChance: 0.12,
        hyperspaceChance: 0.05,
        preferredRange: 350
    },
    hard: {
        aimThreshold: 0.1,
        fireThreshold: 0.15,
        thrustChance: 0.7,
        phaserChance: 0.35,
        photonChance: 0.2,
        hyperspaceChance: 0.1,
        preferredRange: 300
    }
};

export function getAiConfig(difficulty: 'easy' | 'medium' | 'hard'): AiDifficultyConfig {
    return AI_CONFIGS[difficulty];
}
