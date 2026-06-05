import type { BookkeepingDiff } from '../schema';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { GameRecord } from '../../types';
import { ensureGameParty } from '../../party/partyMigration';

export function isPartyRegroupAuthorized(
    beatPlan: PlayerBeatPlan | undefined,
    _game: GameRecord
): boolean {
    return beatPlan?.partyLayout?.regroup === true;
}

/** Apply partyRegroup from bookkeeping when beat plan authorized regroup. */
export function shouldApplyPartyRegroupFromBookkeeping(
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan | undefined,
    game: GameRecord
): boolean {
    if (!diff.partyRegroup) return false;
    ensureGameParty(game);
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;
    return isPartyRegroupAuthorized(beatPlan, game);
}
