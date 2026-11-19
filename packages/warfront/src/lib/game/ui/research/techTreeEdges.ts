import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import type { TechTreeLayoutNode } from '#lib/game/ui/research/techTreeLayout.js';
import {
    TECH_TREE_NODE_HEIGHT,
    TECH_TREE_NODE_WIDTH
} from '#lib/game/ui/research/techTreeLayout.js';

const NODE_HALF_W = TECH_TREE_NODE_WIDTH / 2;
const NODE_HALF_H = TECH_TREE_NODE_HEIGHT / 2;

export interface TechTreeEdge {
    fromId: ResearchProjectId;
    toId: ResearchProjectId;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
}

function distanceCenterToBoxBoundaryAlongUnit(ux: number, uy: number): number {
    const ax = Math.abs(ux);
    const ay = Math.abs(uy);
    const sx = ax < 1e-9 ? Infinity : NODE_HALF_W / ax;
    const sy = ay < 1e-9 ? Infinity : NODE_HALF_H / ay;
    return Math.min(sx, sy);
}

/**
 * Edge from exit on source outline to entry on dest outline along the line
 * between layout centers (same AABB clip as Into the Singularity).
 */
export function clipEdgeBetweenNodeBoxes(
    from: { x: number; y: number },
    to: { x: number; y: number }
): { from: { x: number; y: number }; to: { x: number; y: number } } {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
        return { from: { ...from }, to: { ...to } };
    }
    const ux = dx / len;
    const uy = dy / len;
    const s = distanceCenterToBoxBoundaryAlongUnit(ux, uy);

    const pStart = { x: from.x + ux * s, y: from.y + uy * s };
    const pEnd = { x: to.x - ux * s, y: to.y - uy * s };

    const projStart = (pStart.x - from.x) * ux + (pStart.y - from.y) * uy;
    const projEnd = (pEnd.x - from.x) * ux + (pEnd.y - from.y) * uy;
    if (projStart >= projEnd - 1e-2) {
        const mid = len * 0.45;
        return {
            from: { x: from.x + ux * mid * 0.5, y: from.y + uy * mid * 0.5 },
            to: { x: to.x - ux * mid * 0.5, y: to.y - uy * mid * 0.5 }
        };
    }

    const backLen = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
    if (backLen < 8) {
        const mid = len / 2;
        return {
            from: { x: from.x + ux * mid * 0.5, y: from.y + uy * mid * 0.5 },
            to: { x: to.x - ux * mid * 0.5, y: to.y - uy * mid * 0.5 }
        };
    }
    return { from: pStart, to: pEnd };
}

export function techTreeEdges(nodes: TechTreeLayoutNode[]): TechTreeEdge[] {
    const byId = new Map(nodes.map(n => [n.project.id, n]));
    const edges: TechTreeEdge[] = [];
    for (const node of nodes) {
        for (const req of node.project.requires) {
            const parent = byId.get(req);
            if (!parent) continue;
            const seg = clipEdgeBetweenNodeBoxes(
                { x: parent.x, y: parent.y },
                { x: node.x, y: node.y }
            );
            edges.push({
                fromId: req,
                toId: node.project.id,
                fromX: seg.from.x,
                fromY: seg.from.y,
                toX: seg.to.x,
                toY: seg.to.y
            });
        }
    }
    return edges;
}
