import type { TheaterRollEntry } from '@dnd/game-core/types';
import { dndAudioSystem } from './DndAudioSystem';
import { SOUNDS, type DndSoundType } from './sounds';

export function soundForTheaterRoll(entry: TheaterRollEntry): DndSoundType | null {
    if (entry.skipped) return null;
    if (entry.flair === 'crit') return SOUNDS.DICE_CRIT;
    if (entry.flair === 'fumble') return SOUNDS.DICE_FUMBLE;
    if (entry.kind === 'damage') return SOUNDS.DICE_DAMAGE;
    if (entry.natural !== undefined) return SOUNDS.DICE_ROLL;
    return SOUNDS.DICE_DAMAGE;
}

export async function playTheaterRollSound(entry: TheaterRollEntry): Promise<void> {
    const sound = soundForTheaterRoll(entry);
    if (!sound) return;
    await dndAudioSystem.playSound(sound);
}

export async function initializeDndAudio(): Promise<void> {
    await dndAudioSystem.enable();
    await dndAudioSystem.initializeAudio();
}
