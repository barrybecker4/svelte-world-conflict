import { describe, expect, it } from 'vitest';
import { createCellDigitTracker, isTouchLikePointer } from './cellDigitTarget';

describe('createCellDigitTracker', () => {
    it('fills the selected cell after a clean numpad tap', () => {
        const t = createCellDigitTracker();
        t.select(0, 8);
        t.onNumpadPointerDown(9, 1000);
        expect(t.digitTarget(1010)).toEqual({ row: 0, col: 8 });
        t.onDigitApplied();
        expect(t.getSelected()).toEqual({ row: 0, col: 8 });
    });

    it('does not write a digit when nothing is selected', () => {
        const t = createCellDigitTracker();
        t.onNumpadPointerDown(1, 10);
        expect(t.digitTarget(20)).toBeNull();
    });

    it('keeps the original cell when the same finger downs on a different cell then the numpad', () => {
        const t = createCellDigitTracker();
        t.select(0, 8);
        t.onCellPointerDown(7, 4, 5, 2000);
        t.onNumpadPointerDown(5, 2010);
        expect(t.digitTarget(2020)).toEqual({ row: 0, col: 8 });
        t.onDigitApplied();
        expect(t.getSelected()).toEqual({ row: 0, col: 8 });
    });

    it('does not commit the grazed cell on pointerdown alone', () => {
        const t = createCellDigitTracker();
        t.select(0, 8);
        t.onCellPointerDown(7, 4, 5, 2000);
        expect(t.getSelected()).toEqual({ row: 0, col: 8 });
        expect(t.digitTarget(2005)).toEqual({ row: 0, col: 8 });
    });

    it('selects a new cell on a completed touch and fills that cell on a later numpad tap', () => {
        const t = createCellDigitTracker();
        t.select(0, 8);
        t.onCellPointerDown(3, 3, 2, 2000);
        t.onCellPointerUp(3, 3, 2, 2080);
        expect(t.getSelected()).toEqual({ row: 3, col: 3 });

        t.onNumpadPointerDown(3, 2500);
        expect(t.digitTarget(2510)).toEqual({ row: 3, col: 3 });
        t.onDigitApplied();
        expect(t.getSelected()).toEqual({ row: 3, col: 3 });
    });

    it('ignores a delayed ghost click on the numpad after a completed cell tap', () => {
        const t = createCellDigitTracker({ ghostClickMs: 250 });
        t.select(0, 8);
        t.onCellPointerDown(7, 4, 1, 3000);
        t.onCellPointerUp(7, 4, 1, 3080);
        expect(t.getSelected()).toEqual({ row: 7, col: 4 });
        expect(t.digitTarget(3400)).toBeNull();
    });

    it('uses the pre-gesture cell when a numpad click arrives in the same cell gesture', () => {
        const t = createCellDigitTracker({ ghostClickMs: 250 });
        t.select(0, 8);
        t.onCellPointerDown(7, 4, 1, 3000);
        t.onCellPointerUp(7, 4, 1, 3080);
        expect(t.digitTarget(3100)).toEqual({ row: 0, col: 8 });
        t.onDigitApplied();
        expect(t.getSelected()).toEqual({ row: 0, col: 8 });
    });

    it('fills the newly selected cell when a fast follow-up numpad tap is a new pointer', () => {
        const t = createCellDigitTracker();
        t.select(0, 8);
        t.onCellPointerDown(1, 1, 2, 4000);
        t.onCellPointerUp(1, 1, 2, 4080);
        t.onNumpadPointerDown(7, 4200);
        expect(t.digitTarget(4210)).toEqual({ row: 1, col: 1 });
    });

    it('clear() drops selection and in-flight gesture', () => {
        const t = createCellDigitTracker();
        t.select(2, 2);
        t.onCellPointerDown(8, 8, 1, 1);
        t.clear();
        expect(t.getSelected()).toBeNull();
        expect(t.digitTarget(20)).toBeNull();
    });
});

describe('isTouchLikePointer', () => {
    it('treats finger and pen primary buttons as touch-like', () => {
        expect(isTouchLikePointer({ pointerType: 'touch', button: 0 })).toBe(true);
        expect(isTouchLikePointer({ pointerType: 'pen', button: 0 })).toBe(true);
    });

    it('ignores mouse and non-primary buttons', () => {
        expect(isTouchLikePointer({ pointerType: 'mouse', button: 0 })).toBe(false);
        expect(isTouchLikePointer({ pointerType: 'touch', button: 1 })).toBe(false);
    });
});
