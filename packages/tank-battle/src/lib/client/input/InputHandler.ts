import type { TankInput } from '$lib/game/entities/gameTypes';

export type InputCallback = (input: TankInput) => void;

export const NEUTRAL_TANK_INPUT: TankInput = {
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
};

export class InputHandler {
    private keys = new Set<string>();
    private enabled = true;
    private callback: InputCallback | null = null;
    private neutralCallback: (() => void) | null = null;
    private unlockCallback: (() => void) | null = null;
    private didUnlock = false;
    private boundKeyDown: (e: KeyboardEvent) => void;
    private boundKeyUp: (e: KeyboardEvent) => void;
    private boundBlur: () => void;
    private boundVisibility: () => void;

    constructor() {
        this.boundKeyDown = this.onKeyDown.bind(this);
        this.boundKeyUp = this.onKeyUp.bind(this);
        this.boundBlur = this.handleFocusLoss.bind(this);
        this.boundVisibility = this.handleFocusLoss.bind(this);
    }

    start(callback: InputCallback): void {
        this.callback = callback;
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('blur', this.boundBlur);
        document.addEventListener('visibilitychange', this.boundVisibility);
    }

    stop(): void {
        this.emitNeutral();
        window.removeEventListener('keydown', this.boundKeyDown);
        window.removeEventListener('keyup', this.boundKeyUp);
        window.removeEventListener('blur', this.boundBlur);
        document.removeEventListener('visibilitychange', this.boundVisibility);
        this.keys.clear();
        this.callback = null;
    }

    setEnabled(enabled: boolean): void {
        if (this.enabled && !enabled) {
            this.emitNeutral();
        }
        this.enabled = enabled;
        if (!enabled) this.keys.clear();
    }

    setNeutralCallback(callback: () => void): void {
        this.neutralCallback = callback;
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
        this.maybeUnlock();
        if (!this.enabled) return;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
            e.preventDefault();
        }
        this.keys.add(e.key.toLowerCase());
        this.emit();
    }

    private onKeyUp(e: KeyboardEvent): void {
        this.keys.delete(e.key.toLowerCase());
        this.emit();
    }

    private handleFocusLoss(): void {
        if (!this.enabled) return;
        if (document.hidden) {
            this.keys.clear();
            this.emitNeutral();
        }
    }

    getCurrentInput(): TankInput {
        const k = this.keys;
        return {
            rotateLeft: k.has('arrowleft') || k.has('a'),
            rotateRight: k.has('arrowright') || k.has('d'),
            thrustForward: k.has('arrowup') || k.has('w'),
            thrustReverse: k.has('arrowdown') || k.has('s'),
            fire: k.has(' ')
        };
    }

    private emit(): void {
        this.callback?.(this.getCurrentInput());
    }

    private emitNeutral(): void {
        this.neutralCallback?.();
    }
}
