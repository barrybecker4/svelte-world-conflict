import type { AiCompanyPreset, AiDifficulty } from '#lib/game/types.js';

export type PresetAiCompetitionEntry =
    | { kind: 'standard'; difficulty: AiDifficulty }
    | { kind: 'preset'; preset: AiCompanyPreset };

/** Roster added by "Preset AI competition" in new-game configuration. */
export const PRESET_AI_COMPETITION: readonly PresetAiCompetitionEntry[] = [
    { kind: 'standard', difficulty: 'medium' },
    { kind: 'standard', difficulty: 'hard' },
    { kind: 'preset', preset: 'meta' },
    { kind: 'preset', preset: 'google' },
    { kind: 'preset', preset: 'amazon' },
    { kind: 'preset', preset: 'strategy' },
    { kind: 'preset', preset: 'nvidia' },
    { kind: 'preset', preset: 'tesla' }
];
