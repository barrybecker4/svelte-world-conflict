import type { BookkeepingDiff } from './bookkeeping';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import type { ChatMessage, GameRecord } from '../types';
import { ensureGameParty } from '../party/partyMigration';
import { playerBatchImpliesPartyRegroup } from '../party/partyRegroupIntent';

export function isPartyRegroupAuthorized(
    beatPlan: PlayerBeatPlan | undefined,
    game: GameRecord,
    userBatch?: ChatMessage[]
): boolean {
    if (beatPlan?.partyLayout?.regroup === true) return true;
    if (userBatch && userBatch.length > 0 && playerBatchImpliesPartyRegroup(game, userBatch)) {
        return true;
    }
    return false;
}

/** Apply partyRegroup from bookkeeping when beat plan or player turns authorized regroup. */
export function shouldApplyPartyRegroupFromBookkeeping(
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan | undefined,
    game: GameRecord,
    userBatch?: ChatMessage[]
): boolean {
    if (!diff.partyRegroup) return false;
    ensureGameParty(game);
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;
    return isPartyRegroupAuthorized(beatPlan, game, userBatch);
}
