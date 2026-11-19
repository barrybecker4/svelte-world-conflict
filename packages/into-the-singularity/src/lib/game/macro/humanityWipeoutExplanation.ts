import type { GameEvent } from '#lib/game/types.js';
import { findBlackSwanEvent } from '#lib/game/events/processor/core.js';
import { deterministicPickVariant } from '#lib/game/macro/whatIfFromEventLog.js';

const TERMINAL_EXTINCTION_IDS = new Set(['humanity_wipeout', 'nuclear_war_extinction']);

const NARRATIVE_TYPES = new Set<GameEvent['type']>(['black_swan', 'world_event']);

const CLOSING_LINE = 'No winner remained—civilization did not survive long enough for the markets to matter.';

const GENERIC_FALLBACK_LINES = [
    'Compounding shocks—war, biology, and climate—crossed a threshold no treasury could hedge. The lights went out in clusters, then in continents, then everywhere the ledgers still tried to count.',
    'Institutions that once absorbed crisis after crisis finally exhausted their slack. What began as manageable tail risk hardened into irreversible collapse, and the species did not get a do-over quarter.',
    'The timeline narrowed until only worst cases overlapped: supply chains, trust, and the biosphere failed together. History did not record who was richest at the end—only that the game had no one left to play it.'
] as const;

function getLogEventId(e: GameEvent): string | undefined {
    const id = (e.data as { eventId?: string } | undefined)?.eventId;
    return typeof id === 'string' && id.length > 0 ? id : undefined;
}

function cascadesToHumanityWipeout(eventId: string): boolean {
    const ev = findBlackSwanEvent(eventId);
    if (!ev?.cascadeTriggers?.length) return false;
    return ev.cascadeTriggers.some(t => t.targetEvent === 'humanity_wipeout');
}

function trimParagraphs(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}

function explanationFromOccurred(occurred: readonly string[]): string | null {
    for (let k = occurred.length - 1; k >= 0; k--) {
        const oid = occurred[k];
        if (!oid || !cascadesToHumanityWipeout(oid)) continue;
        const ev = findBlackSwanEvent(oid);
        if (ev?.description) {
            return `${trimParagraphs(ev.description)} ${CLOSING_LINE}`;
        }
    }
    return null;
}

export interface HumanityWipeoutExplanationOptions {
    occurredEventIds?: readonly string[];
    /** e.g. gameId for stable generic fallback copy */
    variantSalt?: string;
}

/**
 * A few sentences explaining why humanity was wiped out, for the Game Over dialog.
 * Uses event log first, then occurredEventIds + event catalog, then deterministic generic copy.
 */
export function buildHumanityWipeoutExplanation(
    eventLog: readonly GameEvent[],
    options?: HumanityWipeoutExplanationOptions
): string {
    const salt = options?.variantSalt ?? '';
    const occurred = options?.occurredEventIds;

    let terminalIndex = -1;
    let terminalEntry: GameEvent | null = null;

    for (let i = eventLog.length - 1; i >= 0; i--) {
        const e = eventLog[i];
        if (e.type === 'game_end') continue;
        if (!NARRATIVE_TYPES.has(e.type)) continue;
        const id = getLogEventId(e);
        if (id && TERMINAL_EXTINCTION_IDS.has(id)) {
            terminalIndex = i;
            terminalEntry = e;
            break;
        }
    }

    if (terminalEntry) {
        const tid = getLogEventId(terminalEntry)!;
        if (tid === 'nuclear_war_extinction') {
            return trimParagraphs(`${terminalEntry.title}. ${terminalEntry.description}`);
        }

        for (let j = terminalIndex - 1; j >= 0; j--) {
            const prev = eventLog[j];
            if (!NARRATIVE_TYPES.has(prev.type)) continue;
            const prevId = getLogEventId(prev);
            if (!prevId || TERMINAL_EXTINCTION_IDS.has(prevId)) continue;
            const body = trimParagraphs(prev.description);
            if (!body) continue;
            return `${body} ${CLOSING_LINE}`;
        }
    }

    if (occurred?.length) {
        const fromOccurred = explanationFromOccurred(occurred);
        if (fromOccurred) return fromOccurred;
    }

    if (terminalEntry && getLogEventId(terminalEntry) === 'humanity_wipeout') {
        const body = trimParagraphs(terminalEntry.description);
        if (body) return `${body} ${CLOSING_LINE}`;
    }

    return deterministicPickVariant(GENERIC_FALLBACK_LINES, salt, 'humanityWipeout:fallback');
}
