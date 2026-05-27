import type { BookkeepingDiff } from './bookkeeping';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import type { GameRecord } from '../types';
import { ensureGameParty } from '../party/partyMigration';

/** Apply partyRegroup from bookkeeping only when the beat plan authorized regroup. */
export function shouldApplyPartyRegroupFromBookkeeping(
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan | undefined,
    game: GameRecord
): boolean {
    if (!diff.partyRegroup) return false;
    ensureGameParty(game);
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;
    return beatPlan?.partyLayout?.regroup === true;
}
