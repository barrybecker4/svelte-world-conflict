export type PlayKeyAction = 'submit' | 'popLetter' | 'none';

/**
 * Keyboard shortcuts while playing (board cells are buttons, so Enter would
 * otherwise re-activate the focused letter and undo it).
 */
export function playKeyAction(
    key: string,
    opts: { isTextInputFocused: boolean; hasDraft: boolean; hasPath: boolean }
): PlayKeyAction {
    if (opts.isTextInputFocused) return 'none';

    if (key === 'Enter') {
        return opts.hasDraft ? 'submit' : 'none';
    }

    if ((key === 'Backspace' || key === 'Delete') && opts.hasPath) {
        return 'popLetter';
    }

    return 'none';
}

/** Enter on a focused cell button must be swallowed even when there is no draft. */
export function shouldPreventPlayKeyDefault(
    key: string,
    opts: { isTextInputFocused: boolean; hasPath: boolean }
): boolean {
    if (opts.isTextInputFocused) return false;
    if (key === 'Enter') return true;
    if ((key === 'Backspace' || key === 'Delete') && opts.hasPath) return true;
    return false;
}

export function isTextInputTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return target.isContentEditable;
}
