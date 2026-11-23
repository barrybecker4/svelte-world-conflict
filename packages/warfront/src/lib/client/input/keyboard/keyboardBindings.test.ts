import { describe, expect, it, vi } from 'vitest';
import { handleMapKeyDown, type MapKeyboardActions } from './keyboardBindings';

function actions(): MapKeyboardActions {
    return {
        selectAllMobile: vi.fn(),
        setAttackMove: vi.fn(),
        stopSelected: vi.fn(),
        onEscape: vi.fn(),
        centerOnHome: vi.fn(),
        jumpToLastAlert: vi.fn(),
        selectNextIdleEngineer: vi.fn(),
        toggleOverview: vi.fn(),
        toggleTechTree: vi.fn(),
        toggleControlsHelp: vi.fn(),
        zoomIn: vi.fn(),
        zoomOut: vi.fn(),
        notePanKey: vi.fn(),
        saveGroup: vi.fn(),
        recallGroup: vi.fn()
    };
}

function keydown(key: string, target: unknown): KeyboardEvent {
    return {
        key,
        target,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        preventDefault: vi.fn()
    } as unknown as KeyboardEvent;
}

const slider = { tagName: 'INPUT', type: 'range' };
const textField = { tagName: 'INPUT', type: 'text' };

describe('handleMapKeyDown focus handling', () => {
    it('Escape cancels even while the game speed slider has focus', () => {
        const a = actions();
        expect(handleMapKeyDown(keydown('Escape', slider), a)).toBe(true);
        expect(a.onEscape).toHaveBeenCalled();
    });

    it('map hotkeys still work from a focused slider, but its arrow keys stay with it', () => {
        const a = actions();
        expect(handleMapKeyDown(keydown('e', slider), a)).toBe(true);
        expect(a.selectNextIdleEngineer).toHaveBeenCalled();
        expect(handleMapKeyDown(keydown('ArrowLeft', slider), a)).toBe(false);
        expect(a.notePanKey).not.toHaveBeenCalled();
    });

    it('G jumps to the last structure alert', () => {
        const a = actions();
        expect(handleMapKeyDown(keydown('g', null), a)).toBe(true);
        expect(a.jumpToLastAlert).toHaveBeenCalled();
    });

    it('text fields keep letter keys but Escape still reaches the map', () => {
        const a = actions();
        expect(handleMapKeyDown(keydown('e', textField), a)).toBe(false);
        expect(a.selectNextIdleEngineer).not.toHaveBeenCalled();
        expect(handleMapKeyDown(keydown('Escape', textField), a)).toBe(true);
    });
});
