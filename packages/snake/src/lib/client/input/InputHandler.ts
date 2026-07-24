import { shouldPreventGameKey, turnDirectionFromKeyboardEvent } from './turnFromKeyboard';

export type TurnCallback = (direction: -1 | 1) => void;

export class InputHandler {
    private enabled = true;
    private callback: TurnCallback | null = null;
    private unlockCallback: (() => void) | null = null;
    private didUnlock = false;
    private boundKeyDown: (e: KeyboardEvent) => void;

    constructor() {
        this.boundKeyDown = this.onKeyDown.bind(this);
    }

    start(callback: TurnCallback): void {
        this.callback = callback;
        // Capture phase so arena controls win over focused buttons/side-panel chrome.
        window.addEventListener('keydown', this.boundKeyDown, true);
    }

    stop(): void {
        window.removeEventListener('keydown', this.boundKeyDown, true);
        this.callback = null;
        this.didUnlock = false;
    }

    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
    }

    setUnlockCallback(callback: () => void): void {
        this.unlockCallback = callback;
    }

    private maybeUnlock(): void {
        if (this.didUnlock || !this.unlockCallback) return;
        this.didUnlock = true;
        this.unlockCallback();
    }

    private onKeyDown(e: KeyboardEvent): void {
        if (e.repeat) return;

        const direction = turnDirectionFromKeyboardEvent(e);
        if (direction === null && !shouldPreventGameKey(e)) return;

        this.maybeUnlock();
        if (shouldPreventGameKey(e)) {
            e.preventDefault();
        }

        if (direction === null || !this.enabled || !this.callback) return;
        this.callback(direction);
    }
}
