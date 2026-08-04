/** Map a keyboard event to a turn direction. Arrows and WASD are equivalent for every player. */

const LEFT_CODES = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_CODES = new Set(['ArrowRight', 'KeyD']);
const LEFT_KEYS = new Set(['arrowleft', 'left', 'a']);
const RIGHT_KEYS = new Set(['arrowright', 'right', 'd']);

const PREVENT_CODES = new Set([
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS'
]);
const PREVENT_KEYS = new Set([
    'arrowleft',
    'arrowright',
    'arrowup',
    'arrowdown',
    'left',
    'right',
    'up',
    'down',
    'a',
    'd',
    'w',
    's'
]);

export function turnDirectionFromKeyboardEvent(
    e: Pick<KeyboardEvent, 'code' | 'key'>
): -1 | 1 | null {
    const key = e.key.toLowerCase();
    if (LEFT_CODES.has(e.code) || LEFT_KEYS.has(key)) return -1;
    if (RIGHT_CODES.has(e.code) || RIGHT_KEYS.has(key)) return 1;
    return null;
}

export function shouldPreventGameKey(e: Pick<KeyboardEvent, 'code' | 'key'>): boolean {
    return PREVENT_CODES.has(e.code) || PREVENT_KEYS.has(e.key.toLowerCase());
}
