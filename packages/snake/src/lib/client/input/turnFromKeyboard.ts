/** Map a keyboard event to a turn direction. Arrows and WASD are equivalent for every player. */
export function turnDirectionFromKeyboardEvent(e: Pick<KeyboardEvent, 'code' | 'key'>): -1 | 1 | null {
    const code = e.code;
    const key = e.key.toLowerCase();

    if (
        code === 'ArrowLeft' ||
        code === 'KeyA' ||
        key === 'arrowleft' ||
        key === 'left' ||
        key === 'a'
    ) {
        return -1;
    }

    if (
        code === 'ArrowRight' ||
        code === 'KeyD' ||
        key === 'arrowright' ||
        key === 'right' ||
        key === 'd'
    ) {
        return 1;
    }

    return null;
}

export function shouldPreventGameKey(e: Pick<KeyboardEvent, 'code' | 'key'>): boolean {
    const code = e.code;
    if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'KeyA' ||
        code === 'KeyD' ||
        code === 'KeyW' ||
        code === 'KeyS'
    ) {
        return true;
    }
    const key = e.key.toLowerCase();
    return (
        key === 'arrowleft' ||
        key === 'arrowright' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'left' ||
        key === 'right' ||
        key === 'up' ||
        key === 'down' ||
        key === 'a' ||
        key === 'd' ||
        key === 'w' ||
        key === 's'
    );
}
