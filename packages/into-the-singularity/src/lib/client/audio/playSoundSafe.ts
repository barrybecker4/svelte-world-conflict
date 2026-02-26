/**
 * Play a sound and swallow any rejection (one dot per line; no chaining at call site).
 */
export function playSoundSafe(
    system: { playSound: (sound: string) => Promise<void> },
    sound: string
): void {
    const promise = system.playSound(sound);
    promise.catch(() => {});
}
