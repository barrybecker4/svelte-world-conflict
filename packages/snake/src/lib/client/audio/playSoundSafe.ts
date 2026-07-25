import { logger } from 'multiplayer-framework/shared';
import type { SoundType } from './sounds';

export function playSoundSafe(
    system: { playSound: (sound: SoundType) => Promise<void> },
    sound: SoundType
): void {
    system.playSound(sound).catch((err: unknown) => {
        logger.debug(`playSoundSafe: ${sound}`, err);
    });
}
