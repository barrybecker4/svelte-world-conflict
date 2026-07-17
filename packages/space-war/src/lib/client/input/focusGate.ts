/** True when the page should treat keyboard ship controls as unavailable. */
export function isKeyboardInputBlocked(windowFocused: boolean, documentHidden: boolean): boolean {
    return !windowFocused || documentHidden;
}
