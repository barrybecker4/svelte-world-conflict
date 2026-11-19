import type { TankControl } from '#lib/game/entities/gameTypes.js';
import { NEUTRAL_TANK_CONTROL } from '#lib/game/constants/tankControl.js';
import { keysFirePressed, keysToTankControl } from './keysToTankControl';

const PREVENT_DEFAULT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

export interface InputChange {
    control: TankControl;
    fire: boolean;
}

export type InputCallback = (change: InputChange) => void;

export class InputHandler {
    private keys = new Set<string>();
    private enabled = true;
    private callback: InputCallback | null = null;
    private unlockCallback: (() => void) | null = null;
    private didUnlock = false;
    private boundKeyDown: (e: KeyboardEvent) => void;
    private boundKeyUp: (e: KeyboardEvent) => void;
    private boundFocusLoss: () => void;

    constructor() {
        this.boundKeyDown = this.onKeyDown.bind(this);
        this.boundKeyUp = this.onKeyUp.bind(this);
        this.boundFocusLoss = this.handleFocusLoss.bind(this);
    }

    start(callback: InputCallback): void {
        this.callback = callback;
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('blur', this.boundFocusLoss);
        document.addEventListener('visibilitychange', this.boundFocusLoss);
    }

    stop(): void {
        this.emitControl(NEUTRAL_TANK_CONTROL);
        window.removeEventListener('keydown', this.boundKeyDown);
        window.removeEventListener('keyup', this.boundKeyUp);
        window.removeEventListener('blur', this.boundFocusLoss);
        document.removeEventListener('visibilitychange', this.boundFocusLoss);
        this.keys.clear();
        this.callback = null;
        this.didUnlock = false;
    }

    setEnabled(enabled: boolean): void {
        if (this.enabled === enabled) return;
        this.enabled = enabled;
        if (enabled) {
            this.emit();
        } else {
            this.keys.clear();
            this.emitControl(NEUTRAL_TANK_CONTROL);
        }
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
        const fire = e.key === ' ';
        this.keys.add(e.key.toLowerCase());
        if (this.enabled) {
            this.emit(fire);
        }
    }

    private onKeyUp(e: KeyboardEvent): void {
        this.keys.delete(e.key.toLowerCase());
        if (this.enabled) {
            this.emit(false);
        }
    }

    private handleFocusLoss(): void {
        if (!this.enabled) return;
        this.keys.clear();
        this.emitControl(NEUTRAL_TANK_CONTROL);
    }

    getCurrentControl(): TankControl {
        return keysToTankControl(this.keys);
    }

    isFirePressed(): boolean {
        return keysFirePressed(this.keys);
    }

    private emitControl(control: TankControl): void {
        this.callback?.({ control, fire: false });
    }

    private emit(fire = false): void {
        this.callback?.({
            control: keysToTankControl(this.keys),
            fire: fire && keysFirePressed(this.keys)
        });
    }
}
