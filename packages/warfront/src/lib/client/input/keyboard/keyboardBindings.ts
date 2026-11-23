const GROUP_COUNT = 5;

/** Callbacks for map hotkeys — keep key→action mapping out of CommandController. */
export interface MapKeyboardActions {
    selectAllMobile(): void;
    setAttackMove(): void;
    stopSelected(): void;
    onEscape(): void;
    centerOnHome(): void;
    jumpToLastAlert(): void;
    selectNextIdleEngineer(): void;
    selectAllIdleEngineers(): void;
    toggleOverview(): void;
    toggleTechTree(): void;
    toggleControlsHelp(): void;
    zoomIn(): void;
    zoomOut(): void;
    notePanKey(key: string): void;
    saveGroup(group: number): void;
    recallGroup(group: number): void;
}

const NON_TEXT_INPUT_TYPES = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'color']);
const SLIDER_KEYS = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end', 'pageup', 'pagedown']);

/**
 * Whether a focused control should keep this key from the map. Text entry keeps every key.
 * Sliders/checkboxes only keep the keys they use, so map hotkeys (and Esc to cancel placement)
 * still work after adjusting game speed.
 */
function focusedControlOwnsKey(target: EventTarget | null, key: string): boolean {
    const el = target as HTMLElement | null;
    const tag = el?.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return true;
    if (tag !== 'INPUT') return false;
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    if (!NON_TEXT_INPUT_TYPES.has(type)) return true;
    if (type === 'range') return SLIDER_KEYS.has(key);
    return key === ' ';
}

/** Handle a map keydown. Returns true when the event was consumed as a binding. */
export function handleMapKeyDown(e: KeyboardEvent, actions: MapKeyboardActions): boolean {
    if (typeof e.key !== 'string') return false;
    const key = e.key.toLowerCase();
    if (key !== 'escape' && focusedControlOwnsKey(e.target, key)) return false;

    if (key >= '1' && key <= String(GROUP_COUNT)) {
        const group = Number(key);
        if (e.ctrlKey || e.metaKey) {
            actions.saveGroup(group);
            e.preventDefault();
        } else {
            actions.recallGroup(group);
        }
        return true;
    }

    switch (key) {
        case 'a':
            if (e.ctrlKey || e.metaKey) {
                actions.selectAllMobile();
                e.preventDefault();
            } else {
                actions.setAttackMove();
            }
            return true;
        case 's':
            actions.stopSelected();
            return true;
        case 'escape':
            actions.onEscape();
            return true;
        case 'f':
            actions.centerOnHome();
            return true;
        case 'g':
            actions.jumpToLastAlert();
            return true;
        case 'e':
            if (e.shiftKey) actions.selectAllIdleEngineers();
            else actions.selectNextIdleEngineer();
            return true;
        case 'o':
        case ' ':
            actions.toggleOverview();
            e.preventDefault();
            return true;
        case 'tab':
            actions.toggleTechTree();
            e.preventDefault();
            return true;
        case '?':
        case 'f1':
            actions.toggleControlsHelp();
            e.preventDefault();
            return true;
        case '=':
        case '+':
        case '.':
        case '>':
            actions.zoomIn();
            return true;
        case '-':
        case ',':
        case '<':
            actions.zoomOut();
            return true;
        case 'arrowup':
        case 'arrowdown':
        case 'arrowleft':
        case 'arrowright':
            actions.notePanKey(key);
            e.preventDefault();
            return true;
        default:
            actions.notePanKey(key);
            return false;
    }
}
