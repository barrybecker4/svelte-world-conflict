import type { TankInput } from '$lib/game/entities/gameTypes';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';
import { describeTankInputChange, keysToTankInput } from './keysToTankInput';

const PREVENT_DEFAULT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

export type InputCallback = (input: TankInput) => void;

export class InputHandler {
    private keys = new Set<string>();
    private enabled = true;
    private callback: InputCallback | null = null;
    private unlockCallback: (() => void) | null = null;
    private didUnlock = false;
    private lastEmitted: TankInput = NEUTRAL_TANK_INPUT;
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
        this.emit(NEUTRAL_TANK_INPUT, 'input stopped');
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
            this.emit(undefined, 'input enabled');
        } else {
            this.keys.clear();
            this.emit(NEUTRAL_TANK_INPUT, 'input disabled');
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
        this.keys.add(e.key.toLowerCase());
        if (this.enabled) {
            this.emit(undefined, `key down '${e.key}'`);
        }
    }

    private onKeyUp(e: KeyboardEvent): void {
        this.keys.delete(e.key.toLowerCase());
        if (this.enabled) {
            this.emit(undefined, `key up '${e.key}'`);
        }
    }

    private handleFocusLoss(): void {
        if (!this.enabled) return;
        this.keys.clear();
        this.emit(NEUTRAL_TANK_INPUT, 'focus lost');
    }

    getCurrentInput(): TankInput {
        return keysToTankInput(this.keys);
    }

    private emit(input?: TankInput, trigger = 'unknown'): void {
        const resolved = input ?? this.getCurrentInput();
        const changes = describeTankInputChange(this.lastEmitted, resolved);
        if (changes.length > 0) {
            console.log(`[TB-MOVE] input changed (${trigger}): ${changes.join(', ')}`);
            this.lastEmitted = resolved;
        }
        this.callback?.(resolved);
    }
}
