import { logger } from 'multiplayer-framework/shared';
import { audioSystem } from './AudioSystem';
import { SOUNDS, type SoundType } from './sounds';

const CUE_GAP_MS = 95;

export function playSoundSafe(system: { playSound: (sound: SoundType) => Promise<void> }, sound: SoundType): void {
    system.playSound(sound).catch((err: unknown) => {
        logger.debug(`playSoundSafe: ${sound}`, err);
    });
}

export function playCueSequence(sounds: SoundType[]): void {
    sounds.forEach((sound, index) => {
        if (index === 0) {
            playSoundSafe(audioSystem, sound);
            return;
        }
        setTimeout(() => playSoundSafe(audioSystem, sound), index * CUE_GAP_MS);
    });
}

const COMPUTE_GAP_MS = 170;
let lastComputeAt = 0;

export function playComputeTick(): void {
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    if (now - lastComputeAt < COMPUTE_GAP_MS) return;
    lastComputeAt = now;
    playSoundSafe(audioSystem, SOUNDS.COMPUTE);
}

function isDisabledControl(control: Element): boolean {
    if (control instanceof HTMLButtonElement || control instanceof HTMLSelectElement) {
        return control.disabled;
    }
    return control.getAttribute('aria-disabled') === 'true' || control.hasAttribute('disabled');
}

/** Quiet click on interactive controls. Specific game SFX still play on top. */
export function attachUiClickSounds(): () => void {
    const handler = (event: MouseEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const control = target.closest('button, a[href], summary, [role="button"], select');
        if (!control || isDisabledControl(control)) return;
        playSoundSafe(audioSystem, SOUNDS.CLICK);
    };
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
}
