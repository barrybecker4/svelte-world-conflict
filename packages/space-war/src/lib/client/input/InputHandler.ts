import type { ShipControl } from '#lib/game/entities/gameTypes.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import { keysFirePhaser, keysFirePhoton, keysHyperspace, keysToShipControl } from './keysToShipControl';

const PREVENT_DEFAULT_KEYS = new Set([
    'q',
    'w',
    'e',
    'a',
    's',
    'd',
    'z',
    'x',
    'c',
    'escape',
    'arrowleft',
    'arrowright',
    'arrowup',
    'arrowdown',
    ' '
]);

const HYPERSPACE_KEYS = new Set(['x', 'escape']);

export interface InputChange {
    control: ShipControl;
    firePhaser: boolean;
    firePhoton: boolean;
    hyperspace: boolean;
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
    private boundVisibilityChange: () => void;

    constructor() {
        this.boundKeyDown = this.onKeyDown.bind(this);
        this.boundKeyUp = this.onKeyUp.bind(this);
        this.boundFocusLoss = this.handleFocusLoss.bind(this);
        this.boundVisibilityChange = this.handleVisibilityChange.bind(this);
    }

    start(callback: InputCallback): void {
        this.callback = callback;
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('blur', this.boundFocusLoss);
        document.addEventListener('visibilitychange', this.boundVisibilityChange);
    }

    stop(): void {
        this.emitControl(NEUTRAL_SHIP_CONTROL);
        window.removeEventListener('keydown', this.boundKeyDown);
        window.removeEventListener('keyup', this.boundKeyUp);
        window.removeEventListener('blur', this.boundFocusLoss);
        document.removeEventListener('visibilitychange', this.boundVisibilityChange);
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
            this.emitControl(NEUTRAL_SHIP_CONTROL);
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
        const key = e.key.toLowerCase();
        if (e.repeat && !HYPERSPACE_KEYS.has(key)) return;
        this.maybeUnlock();
        if (PREVENT_DEFAULT_KEYS.has(key)) {
            e.preventDefault();
        }
        const firePhaser = key === 'q' || key === 'arrowdown';
        const firePhoton = key === 'e' || key === ' ';
        const hyperspace = HYPERSPACE_KEYS.has(key);
        this.keys.add(key);
        if (this.enabled) {
            this.emit(firePhaser, firePhoton, hyperspace);
        }
    }

    private onKeyUp(e: KeyboardEvent): void {
        this.keys.delete(e.key.toLowerCase());
        if (this.enabled) {
            this.emit(false, false, false);
        }
    }

    private handleFocusLoss(): void {
        if (!this.enabled) return;
        this.keys.clear();
        this.emitControl(NEUTRAL_SHIP_CONTROL);
    }

    /** Only clear held keys when the tab is actually hidden — not on every visibilitychange. */
    private handleVisibilityChange(): void {
        if (document.hidden) {
            this.handleFocusLoss();
        }
    }

    getCurrentControl(): ShipControl {
        return keysToShipControl(this.keys);
    }

    private emitControl(control: ShipControl): void {
        this.callback?.({ control, firePhaser: false, firePhoton: false, hyperspace: false });
    }

    private emit(firePhaser = false, firePhoton = false, hyperspace = false): void {
        this.callback?.({
            control: keysToShipControl(this.keys),
            firePhaser: firePhaser && keysFirePhaser(this.keys),
            firePhoton: firePhoton && keysFirePhoton(this.keys),
            hyperspace: hyperspace && keysHyperspace(this.keys)
        });
    }
}
