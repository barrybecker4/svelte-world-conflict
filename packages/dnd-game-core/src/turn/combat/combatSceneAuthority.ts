import type { ResolvedRoll } from '../../dice/resolveRolls';
import { formatMapCreatureTokensAtRoom } from '../../map/view/format/promptFormat';
import { getActiveLevelState } from '../../level/levelState';
import type { GameRecord } from '../../types';
import { combatHostilesForAnchorSlot } from './combatHostiles';

function enemyAttackLabels(resolvedRolls: ResolvedRoll[] | undefined): string[] {
    if (!resolvedRolls?.length) return [];
    return resolvedRolls
        .filter((r) => r.kind === 'attack' && /^srv-en-/i.test(r.id))
        .map((r) => r.label.trim())
        .filter(Boolean);
}

function hasCombatRolls(resolvedRolls: ResolvedRoll[] | undefined): boolean {
    return resolvedRolls?.some((r) => r.kind === 'attack' || r.kind === 'damage') === true;
}

function defeatedEntitiesInPartyRoom(game: GameRecord, roomId: string): string[] {
    const lines: string[] = [];
    const seen = new Set<string>();
    const levelState = getActiveLevelState(game);
    const map = game.dnd.explorationMap;

    if (levelState) {
        for (const entity of levelState.blueprint.entities) {
            if (entity.roomId !== roomId) continue;
            const state = levelState.revealState.entityStates[entity.id] ?? 'hidden';
            if (state !== 'defeated') continue;
            if (seen.has(entity.id)) continue;
            seen.add(entity.id);
            const count = entity.count && entity.count > 1 ? ` ×${entity.count}` : '';
            lines.push(`- ${entity.id}: ${entity.label}${count} [defeated]`);
        }
    }

    for (const marker of map?.entityMarkers?.[roomId] ?? []) {
        if (marker.state !== 'defeated') continue;
        const refId = marker.entityId.trim();
        if (!refId || seen.has(refId)) continue;
        seen.add(refId);
        lines.push(`- ${refId}: ${marker.label.trim() || refId} [defeated]`);
    }

    return lines;
}

/**
 * Short mandate so narrative matches map tokens, party room, and SERVER ROLLS enemy labels.
 */
export function formatCombatSceneAuthorityForPrompt(
    game: GameRecord,
    anchorSlot: number | undefined,
    resolvedRolls?: ResolvedRoll[]
): string | undefined {
    if (anchorSlot == null) return undefined;

    const map = game.dnd.explorationMap;
    const roomId = map?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return undefined;

    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot);
    const defeated = defeatedEntitiesInPartyRoom(game, roomId);
    if (hostiles.length === 0 && !hasCombatRolls(resolvedRolls) && defeated.length === 0) {
        return undefined;
    }

    const roomLabel = map?.locations[roomId]?.label ?? roomId;
    const creatures = formatMapCreatureTokensAtRoom(map, roomId);
    const enemyLabels = enemyAttackLabels(resolvedRolls);

    const lines = [
        'COMBAT SCENE AUTHORITY (overrides player-named enemy types and creatures in other rooms):',
        `- Party is in: ${roomLabel} (${roomId})`,
        `- Active enemies in THIS room (map + mechanics): ${creatures}`
    ];
    if (defeated.length > 0) {
        lines.push(
            '- DEFEATED IN THIS ROOM (dead — do not describe as alive, attacking, moving, or a threat):',
            ...defeated
        );
    }
    if (enemyLabels.length > 0) {
        lines.push(
            `- SERVER ROLL enemy attacks this beat: ${enemyLabels.join('; ')} — narrate these enemy types only.`
        );
    }
    lines.push(
        "- Describe this room's environment — not scenery from other mapped rooms unless VALIDATED MOVE moved the party there.",
        '- If PLAYER TURN(S) name different enemies (e.g. "zombies" while Wolves are listed above), narrate the action against the enemies actually in this room.',
        '- Never contradict DEFEATED IN THIS ROOM — a slain foe stays dead unless bookkeeping explicitly revives it.'
    );
    return lines.join('\n');
}
