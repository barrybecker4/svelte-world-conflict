import type { CharacterSheet, ChatMessage, GameRecord, PartyLayout } from '../../types';
import { getGroupForSlot } from '../../party/partyLayout';
import {
    isMovementNone,
    type MovementIntent,
    type PlayerBeatPlan,
    type PlayerBeatPlanMovement
} from '../../turn/plan/playerBeatPlan';
import { isBlueprintMode } from '../levelState';
import { resolveBlueprintMovementFromIntent } from './blueprintMovementResolver';
import { resolveFreeformMovementFromIntent } from './freeformMovementResolver';
import type { PlayerMovementResolution } from './movementResolutionTypes';

function slotIdsToNumbers(sheetIds: string[]): number[] {
    return sheetIds.map(id => Number.parseInt(id, 10)).filter(n => !Number.isNaN(n));
}

function movingSlotsFromSplitPlan(
    plan: PlayerBeatPlan | undefined,
    playerMessages: ChatMessage[] | undefined,
    witnessingSlots: number[]
): number[] | undefined {
    const split = plan?.partyLayout?.split;
    if (!split || split.groups.length < 2 || !playerMessages?.length) return undefined;

    const authorSlot = playerMessages.find(m => typeof m.authorSlot === 'number')?.authorSlot;
    if (typeof authorSlot !== 'number') return undefined;

    for (const group of split.groups) {
        const slots = slotIdsToNumbers(group.sheetIds);
        if (slots.includes(authorSlot)) {
            const filtered = slots.filter(s => witnessingSlots.includes(s));
            return filtered.length > 0 ? filtered : slots;
        }
    }
    return undefined;
}

/** True when movers are already partitioned away from other witnesses (party split applied). */
function moversSeparatedFromOtherWitnesses(
    party: PartyLayout | undefined,
    movers: number[],
    witnessingSlots: number[]
): boolean {
    if (!party) return false;
    const moverSet = new Set(movers);
    const others = witnessingSlots.filter(s => !moverSet.has(s));
    if (others.length === 0) return true;
    for (const slot of movers) {
        const group = getGroupForSlot(party, slot);
        if (!group) return false;
        if (others.some(o => group.memberSlots.includes(o))) return false;
    }
    return true;
}

function movingSlotsFromBeatPlan(
    game: GameRecord,
    movement: MovementIntent,
    witnessingSlots: number[],
    plan?: PlayerBeatPlan,
    playerMessages?: ChatMessage[]
): number[] {
    if (movement.slots?.length) {
        const want = new Set(movement.slots);
        const filtered = witnessingSlots.filter(s => want.has(String(s)));
        if (filtered.length > 0) {
            // Subset slots while the party is still unified desync map tokens from "Together".
            if (
                filtered.length < witnessingSlots.length &&
                !moversSeparatedFromOtherWitnesses(game.dnd.party, filtered, witnessingSlots)
            ) {
                return witnessingSlots;
            }
            return filtered;
        }
    }

    const fromSplit = movingSlotsFromSplitPlan(plan, playerMessages, witnessingSlots);
    if (
        fromSplit?.length &&
        (fromSplit.length === witnessingSlots.length ||
            moversSeparatedFromOtherWitnesses(game.dnd.party, fromSplit, witnessingSlots))
    ) {
        return fromSplit;
    }

    return witnessingSlots;
}

/** Resolve movement from structured PlayerBeatPlan or client movementIntent (no NL parsing). */
export function resolveMovementFromBeatPlan(
    game: GameRecord,
    movement: PlayerBeatPlanMovement,
    witnessingSlots: number[],
    _sheets: Record<string, CharacterSheet>,
    plan?: PlayerBeatPlan,
    playerMessages?: ChatMessage[]
): PlayerMovementResolution {
    if (isMovementNone(movement)) {
        return { status: 'none' };
    }

    const movingSlots = movingSlotsFromBeatPlan(game, movement, witnessingSlots, plan, playerMessages);
    if (movingSlots.length === 0) {
        return { status: 'none' };
    }

    const map = game.dnd.explorationMap;
    const fromRoomId = map?.positions[String(movingSlots[0]!)];
    if (!fromRoomId) {
        return { status: 'none' };
    }

    if (isBlueprintMode(game)) {
        return resolveBlueprintMovementFromIntent(game, movement, movingSlots, fromRoomId);
    }

    return resolveFreeformMovementFromIntent(game, movement, movingSlots, fromRoomId);
}
