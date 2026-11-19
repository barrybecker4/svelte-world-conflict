import type { Company, GameState } from '#lib/game/types.js';

export interface MilestonePatentSoundDelta {
    playMacroMilestoneUnlock: boolean;
    playPatentFromTechState: boolean;
    /** Present when `newState.macro` exists — mirrors GameView tracking. */
    achievedMilestones?: string[];
    /** Present when `newCompany.techState` exists. */
    unlockedMilestones?: string[];
    unlockedPatents?: string[];
}

/**
 * Derives which one-shot sounds to play when game state / company tech advances.
 * Does not play audio — caller uses `playSoundSafe` with `SOUNDS`.
 */
export function computeMilestonePatentSoundDelta(
    prevState: GameState | null,
    newState: GameState | null,
    prevCompany: Company | null,
    newCompany: Company | null,
    prevAchievedMacro: string[],
    _prevUnlockedMilestones: string[],
    prevPatents: string[]
): MilestonePatentSoundDelta {
    let playMacroMilestoneUnlock = false;
    let playPatentFromTechState = false;
    let achievedMilestones: string[] | undefined;
    let unlockedMilestones: string[] | undefined;
    let unlockedPatents: string[] | undefined;

    if (newState?.macro) {
        const achieved = newState.macro.achievedMilestones ?? [];
        if (prevState && achieved.length > prevAchievedMacro.length) {
            playMacroMilestoneUnlock = true;
        }
        achievedMilestones = [...achieved];
    }

    if (newCompany?.techState) {
        const ms = newCompany.techState.unlockedMilestones ?? [];
        const patents = newCompany.techState.unlockedPatents ?? [];
        if (prevCompany && patents.length > prevPatents.length) {
            playPatentFromTechState = true;
        }
        unlockedMilestones = [...ms];
        unlockedPatents = [...patents];
    }

    return {
        playMacroMilestoneUnlock,
        playPatentFromTechState,
        achievedMilestones,
        unlockedMilestones,
        unlockedPatents
    };
}
