import type { MacroState } from '$lib/game/types';

const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

export function getBitcoinStandardTriggerDate(macro: Pick<MacroState, 'pendingCascades'>): Date | null {
    const bitcoinStandardCascade = macro.pendingCascades.find((cascade) => cascade.eventId === 'bitcoin_standard');
    const rawTriggerDate = bitcoinStandardCascade?.triggerDate;
    if (rawTriggerDate == null) return null;
    const triggerDate = rawTriggerDate instanceof Date ? rawTriggerDate : new Date(rawTriggerDate);
    if (Number.isNaN(triggerDate.getTime())) return null;
    return triggerDate;
}

function formatTransitionDate(triggerDate: Date): string {
    return triggerDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

export function applyTransitionDatePlaceholder(description: string, triggerDate: Date | null): string {
    if (!description.includes(TRANSITION_DATE_PLACEHOLDER)) return description;
    if (triggerDate == null) return description.replace(` on ${TRANSITION_DATE_PLACEHOLDER}`, '.');
    const formattedDate = formatTransitionDate(triggerDate);
    return description.replace(TRANSITION_DATE_PLACEHOLDER, formattedDate);
}
