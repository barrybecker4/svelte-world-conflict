import type { BookkeepingDiff } from './bookkeeping';
import type { GameRecord } from '../types';
import { ensureGameParty } from '../party/partyMigration';
import { inferPartyRegroupFromMessages } from '../party/partyLayoutFromText';

export function shouldApplyBookkeepingPartyRegroup(
    game: GameRecord,
    narrative: string,
    playerTurns: string
): boolean {
    ensureGameParty(game);
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;
    const texts = [playerTurns, narrative].filter((t) => t.trim().length > 0);
    if (texts.length === 0) return false;
    return inferPartyRegroupFromMessages(texts, game.dnd.party);
}

export function filterBookkeepingPartyRegroup(
    diff: BookkeepingDiff,
    game: GameRecord,
    narrative: string,
    playerTurns: string
): BookkeepingDiff {
    if (!diff.partyRegroup) return diff;
    if (shouldApplyBookkeepingPartyRegroup(game, narrative, playerTurns)) return diff;
    const { partyRegroup: _removed, ...rest } = diff;
    return rest;
}
