import type { ChatMessage, GameRecord } from '../types';
import { buildNameSlots, slotsMentionedInText } from './partyLayoutFromText';
import { getGroupForSlot } from './partyLayout';

const COOPERATIVE_REGROUP_PATTERNS = [
    /\bregroup\b/i,
    /\brejoin\b/i,
    /\bmeet\s+(up|back)\b/i,
    /\brendezvous\b/i,
    /\b(wait\s+for|catch\s+up\s+with)\b/i,
    /\b(back|return)\s+to\b/i,
    /\b(reunite|join\s+up)\b/i,
    /\bwork\s+together\b/i,
    /\bfight\s+together\b/i,
    /\bhelp\s+(you\s+)?fight\b/i,
    /\bhelp\b[^.]{0,40}\b(fight|attack|battle)\b/i,
    /\b(fight|attack|charge)\b[^.]{0,40}\b(together|with\s+you|with\s+us|alongside)\b/i,
    /\b(together|alongside)\s+(with\s+)?(you|us|the\s+party)\b/i
];

const ALLY_REFERENCE_REGROUP =
    /\b(help|join|rejoin|return|back|fight\s+with|stand\s+with|side\s+with|catch\s+up)\b/i;

/** True when player messages indicate reuniting while the party is split. */
export function playerBatchImpliesPartyRegroup(
    game: GameRecord,
    userBatch: ChatMessage[]
): boolean {
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;
    const combined = userBatch.map((m) => m.text).join('\n');
    if (!combined.trim()) return false;

    if (COOPERATIVE_REGROUP_PATTERNS.some((re) => re.test(combined))) return true;

    const nameSlots = buildNameSlots(game.dnd.sheets);
    const authorSlots = [
        ...new Set(
            userBatch
                .filter((m) => typeof m.authorSlot === 'number')
                .map((m) => m.authorSlot as number)
        )
    ];
    for (const authorSlot of authorSlots) {
        const myGroup = getGroupForSlot(game.dnd.party, authorSlot);
        if (!myGroup) continue;
        const otherSlots = game.dnd.party.groups
            .filter((g) => g.id !== myGroup.id)
            .flatMap((g) => g.memberSlots);
        const mentioned = slotsMentionedInText(combined, nameSlots);
        if (mentioned.some((s) => otherSlots.includes(s)) && ALLY_REFERENCE_REGROUP.test(combined)) {
            return true;
        }
    }
    return false;
}
