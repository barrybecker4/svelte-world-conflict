export interface ControlEntry {
    /** Mouse / keyboard gesture. */
    keys: string;
    /** Touch equivalent, when one exists. */
    touch?: string;
    action: string;
}

export interface ControlSection {
    title: string;
    entries: ControlEntry[];
}

export const CONTROLS_REFERENCE: ControlSection[] = [
    {
        title: 'Select',
        entries: [
            { keys: 'Left-click', touch: 'Tap', action: 'Select a unit or structure' },
            {
                keys: 'Left-drag',
                touch: 'Drag',
                action: 'Box-select units (combat units first; engineers only if the box has no army)'
            },
            { keys: 'Shift+click / Shift+drag', action: 'Add to or remove from the selection' },
            {
                keys: 'Double-click',
                touch: 'Double-tap',
                action: 'Select all of that type on screen'
            },
            { keys: 'Ctrl/Cmd+A', action: 'Select all combat units (engineers excluded)' },
            { keys: 'E', action: 'Select the next idle engineer' },
            { keys: 'Shift+E', action: 'Select all idle engineers' },
            { keys: 'Ctrl/Cmd+1–5', action: 'Save a control group' },
            { keys: '1–5', action: 'Recall a control group' },
            { keys: 'Esc / click empty ground', action: 'Clear the selection' }
        ]
    },
    {
        title: 'Orders',
        entries: [
            { keys: 'Right-click ground', touch: 'Tap ground', action: 'Move (ignores enemies)' },
            {
                keys: 'A, then click ground',
                touch: 'Attack-Move button, then tap',
                action: 'Attack-move: advance and engage enemies on the way'
            },
            { keys: 'Right-click enemy', touch: 'Long-press enemy', action: 'Attack' },
            { keys: 'Right-click friendly', touch: 'Long-press friendly', action: 'Assist / repair' },
            { keys: 'Shift+right-click', touch: 'Queue toggle', action: 'Queue the order' },
            { keys: 'S', action: 'Stop and hold fire' }
        ]
    },
    {
        title: 'Camera',
        entries: [
            {
                keys: 'Right-drag / middle-drag / trackpad scroll / arrows',
                touch: 'Long-press drag / two fingers',
                action: 'Pan'
            },
            { keys: 'Ctrl+wheel / trackpad pinch / = and -', touch: 'Pinch', action: 'Zoom' },
            { keys: 'Space / O', action: 'Toggle the full-map overview' },
            { keys: 'F', action: 'Jump to your HQ' },
            { keys: 'G', action: 'Jump to the last building under attack' }
        ]
    },
    {
        title: 'Panels',
        entries: [
            { keys: 'Tab', action: 'Tech tree' },
            { keys: '? / F1', action: 'This controls list' }
        ]
    }
];

export function selectAllCombatNotice(count: number): string {
    if (count === 0) return 'No combat units to select (Ctrl/Cmd+A skips engineers).';
    const noun = count === 1 ? 'combat unit' : 'combat units';
    return `Selected ${count} ${noun} (engineers excluded).`;
}
