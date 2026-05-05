const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

function normalizeDate(raw: Date | string | undefined): Date | null {
    if (raw == null) return null;
    const triggerDate = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(triggerDate.getTime())) return null;
    return triggerDate;
}

type BitcoinStandardCascadeRow = {
    eventId: string;
    triggerDate?: Date | string;
};

/** Client wire macro and full `MacroState` both schedule via pending rows or planned date. */
export type BitcoinStandardScheduleMacro = {
    pendingCascades?: ReadonlyArray<BitcoinStandardCascadeRow>;
    plannedBitcoinStandardDate?: Date | string;
};

export function getBitcoinStandardTriggerDate(macro: BitcoinStandardScheduleMacro): Date | null {
    const pending = macro.pendingCascades ?? [];
    const bitcoinStandardCascade = pending.find(cascade => cascade.eventId === 'bitcoin_standard');
    const fromCascade = normalizeDate(bitcoinStandardCascade?.triggerDate);
    if (fromCascade != null) return fromCascade;
    return normalizeDate(macro.plannedBitcoinStandardDate);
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
