import { logger } from 'multiplayer-framework/shared';

/**
 * Play a sound and swallow any rejection (one dot per line; no chaining at call site).
 */
export function playSoundSafe(system: { playSound: (sound: string) => Promise<void> }, sound: string): void {
    system.playSound(sound).catch((err: unknown) => {
        logger.debug(`playSoundSafe: ${sound}`, err);
    });
}
