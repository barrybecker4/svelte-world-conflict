export type TurnCallback = (direction: -1 | 1) => void;

const LEFT_KEYS = new Set(['arrowleft', 'a']);
const RIGHT_KEYS = new Set(['arrowright', 'd']);
const PREVENT_DEFAULT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D', 'w', 'W', 's', 'S']);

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
        window.addEventListener('keydown', this.boundKeyDown);
    }

    stop(): void {
        window.removeEventListener('keydown', this.boundKeyDown);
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
        this.maybeUnlock();
        if (PREVENT_DEFAULT_KEYS.has(e.key)) {
            e.preventDefault();
        }
        if (!this.enabled || !this.callback) return;

        const key = e.key.toLowerCase();
        if (LEFT_KEYS.has(key)) {
            this.callback(-1);
        } else if (RIGHT_KEYS.has(key)) {
            this.callback(1);
        }
    }
}
