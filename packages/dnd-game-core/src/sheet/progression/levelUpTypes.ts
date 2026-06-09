export type LevelUpStep = 'hp' | 'asi' | 'spell';

export interface PendingLevelUp {
    targetLevel: number;
    fromLevel: number;
    steps: LevelUpStep[];
    completedSteps: LevelUpStep[];
    createdAt: number;
    /** Set when the player rolls HP; commit must match this total. */
    hpRollPreview?: number;
}

export type HpGainMode = 'average' | 'roll';

export interface LevelUpHpChoices {
    mode: HpGainMode;
    /** Confirmed roll total when mode is roll (from preview or commit). */
    rollTotal?: number;
}

export type AbilityKey = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';

export interface LevelUpAsiChoices {
    abilityAdd: Partial<Record<AbilityKey, number>>;
}

export interface LevelUpSpellChoices {
    spells: Array<{ id: string; name: string; level: number; prepared?: boolean }>;
}

export type LevelUpStepChoices = LevelUpHpChoices | LevelUpAsiChoices | LevelUpSpellChoices;
