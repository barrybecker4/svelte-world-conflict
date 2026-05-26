import type { MapDirection } from '../map/mapDirections';
import type { GameRecord, ScenarioLevelConstraints } from '../types';
import { adjacenciesForLevel, requireLevelConstraints, roomLevelId } from './levelConstraints';

const DIR_LABEL: Record<MapDirection, string> = {
    n: 'north',
    s: 'south',
    e: 'east',
    w: 'west'
};

interface RouteNode {
    levelId: string;
    roomId: string;
}

interface RouteStep {
    verb: string;
    toRoomId: string;
    toLabel: string;
}

function normalizeLabel(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function roomLabel(constraints: ScenarioLevelConstraints, roomId: string): string {
    const room = constraints.requiredRooms.find((r) => r.roomId === roomId);
    return room?.label ?? roomId;
}

function transitionVerb(direction: string): string {
    switch (direction) {
        case 'down':
            return 'descend';
        case 'up':
            return 'climb up';
        case 'enter':
            return 'enter';
        case 'exit':
            return 'exit';
        default:
            return 'go';
    }
}

function compassVerb(direction: MapDirection | undefined): string {
    return direction ? `go ${DIR_LABEL[direction]}` : 'go';
}

function expandNeighbors(
    constraints: ScenarioLevelConstraints,
    node: RouteNode
): RouteStep[] {
    const steps: RouteStep[] = [];
    for (const adj of adjacenciesForLevel(constraints, node.levelId)) {
        let toRoomId: string | undefined;
        let direction: MapDirection | undefined;
        if (adj.from === node.roomId) {
            toRoomId = adj.to;
            direction = adj.direction;
        } else if (adj.to === node.roomId) {
            toRoomId = adj.from;
            const opposite: Record<MapDirection, MapDirection> = {
                n: 's',
                s: 'n',
                e: 'w',
                w: 'e'
            };
            direction = adj.direction ? opposite[adj.direction] : undefined;
        }
        if (!toRoomId) continue;
        steps.push({
            verb: compassVerb(direction),
            toRoomId,
            toLabel: roomLabel(constraints, toRoomId)
        });
    }
    for (const t of constraints.levelTransitions) {
        if (t.fromLevelId !== node.levelId || t.fromRoomId !== node.roomId) continue;
        steps.push({
            verb: transitionVerb(t.direction),
            toRoomId: t.toRoomId,
            toLabel: roomLabel(constraints, t.toRoomId)
        });
    }
    return steps;
}

function findRouteSteps(
    constraints: ScenarioLevelConstraints,
    from: RouteNode,
    targetRoomId: string
): RouteStep[] | undefined {
    if (from.roomId === targetRoomId) return [];

    const targetLevel = roomLevelId(constraints, targetRoomId);
    if (!targetLevel) return undefined;

    const startKey = `${from.levelId}:${from.roomId}`;
    const goalKey = `${targetLevel}:${targetRoomId}`;
    const queue: Array<{ node: RouteNode; steps: RouteStep[] }> = [{ node: from, steps: [] }];
    const seen = new Set([startKey]);

    while (queue.length > 0) {
        const { node, steps } = queue.shift()!;
        for (const edge of expandNeighbors(constraints, node)) {
            const nextLevel = roomLevelId(constraints, edge.toRoomId) ?? node.levelId;
            const next: RouteNode = { levelId: nextLevel, roomId: edge.toRoomId };
            const key = `${next.levelId}:${next.roomId}`;
            if (seen.has(key)) continue;
            const nextSteps = [...steps, edge];
            if (key === goalKey) return nextSteps;
            seen.add(key);
            queue.push({ node: next, steps: nextSteps });
        }
    }
    return undefined;
}

export function findDestinationRoomInText(
    constraints: ScenarioLevelConstraints,
    text: string
): string | undefined {
    const lower = text.toLowerCase();
    let best: { roomId: string; score: number } | undefined;
    for (const room of constraints.requiredRooms) {
        const labelNorm = normalizeLabel(room.label);
        const idNorm = normalizeLabel(room.roomId.replace(/-/g, ' '));
        const words = labelNorm.split(' ').filter((w) => w.length >= 4);
        let score = 0;
        if (lower.includes(labelNorm) || lower.includes(idNorm)) score += 5;
        for (const word of words) {
            if (lower.includes(word)) score += 2;
        }
        if (/\bchieftain\b/i.test(lower) && room.roomId === 'chieftain-hall') score += 6;
        if (/\borc\s+war\b/i.test(lower) && room.roomId === 'orc-war-camp') score += 6;
        if (/\bglacier\s+hold\b/i.test(lower) && room.roomId === 'frost-arch') score += 4;
        if (!best || score > best.score) {
            if (score >= 4) best = { roomId: room.roomId, score };
        }
    }
    return best?.roomId;
}

export function routeHintBetweenRooms(
    game: GameRecord,
    fromRoomId: string,
    targetRoomId: string
): string | undefined {
    const map = game.dnd.explorationMap;
    const levels = game.dnd.campaignLevels;
    if (!map || !levels) return undefined;

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const fromLevel = roomLevelId(constraints, fromRoomId);
    if (!fromLevel) return undefined;

    const steps = findRouteSteps(
        constraints,
        { levelId: fromLevel, roomId: fromRoomId },
        targetRoomId
    );
    if (!steps?.length) return undefined;

    const here = map.locations[fromRoomId]?.label ?? fromRoomId;
    const target = roomLabel(constraints, targetRoomId);
    const parts = steps.map((s) => {
        if (s.verb === 'descend' || s.verb === 'climb up') {
            return `${s.verb} to ${s.toLabel}`;
        }
        return `${s.verb} to ${s.toLabel}`;
    });
    return `There is no direct route from ${here} to ${target}. To get there: ${parts.join(', then ')}.`;
}

export function hintForMovementWithDestination(
    game: GameRecord,
    fromRoomId: string,
    playerText: string,
    blockedDirection?: MapDirection
): string | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const destRoom = findDestinationRoomInText(constraints, playerText);
    if (destRoom && destRoom !== fromRoomId) {
        const route = routeHintBetweenRooms(game, fromRoomId, destRoom);
        if (route) {
            if (blockedDirection) {
                const dir = DIR_LABEL[blockedDirection];
                return route.replace(
                    'There is no direct route',
                    `There is no passage ${dir}`
                );
            }
            return route;
        }
    }
    return undefined;
}

export function firstStepTowardDestination(
    game: GameRecord,
    fromRoomId: string,
    targetRoomId: string
): RouteStep | undefined {
    const levels = game.dnd.campaignLevels;
    if (!levels) return undefined;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const fromLevel = roomLevelId(constraints, fromRoomId);
    if (!fromLevel) return undefined;
    return findRouteSteps(
        constraints,
        { levelId: fromLevel, roomId: fromRoomId },
        targetRoomId
    )?.[0];
}
