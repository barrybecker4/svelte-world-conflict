import type { GameRecord } from '../../types';
import { combatHostilesForAnchorSlot } from './combatHostiles';

/** True when hostile creatures share the anchor PC's room (combat mechanics apply). */
export function partyInActiveCombat(game: GameRecord, anchorSlot: number | undefined): boolean {
    if (anchorSlot == null) return false;
    return combatHostilesForAnchorSlot(game, anchorSlot).length > 0;
}
