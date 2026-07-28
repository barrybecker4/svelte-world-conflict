import {
    RESEARCH_PROJECTS,
    RESEARCH_PROJECT_IDS,
    type ResearchProjectDef,
    type ResearchProjectId
} from '$lib/game/constants/researchProjects';

export interface TechTreeLayoutNode {
    project: ResearchProjectDef;
    x: number;
    y: number;
    level: number;
}

function validPrereqsFor(
    project: ResearchProjectDef,
    map: Map<ResearchProjectId, ResearchProjectDef>
): ResearchProjectId[] {
    return project.requires.filter(p => p !== project.id && map.has(p));
}

function buildProjectMap(): Map<ResearchProjectId, ResearchProjectDef> {
    const map = new Map<ResearchProjectId, ResearchProjectDef>();
    for (const id of RESEARCH_PROJECT_IDS) {
        map.set(id, RESEARCH_PROJECTS[id]);
    }
    return map;
}

function calculateLevels(
    map: Map<ResearchProjectId, ResearchProjectDef>
): Map<ResearchProjectId, number> {
    const levelMemo = new Map<ResearchProjectId, number>();
    const visiting = new Set<ResearchProjectId>();

    const getLevel = (id: ResearchProjectId): number => {
        const cached = levelMemo.get(id);
        if (cached !== undefined) return cached;
        // Cycle in requires: treat as root so layout still completes (catalog must stay acyclic).
        if (visiting.has(id)) return 0;
        visiting.add(id);

        const project = map.get(id);
        if (!project) {
            visiting.delete(id);
            levelMemo.set(id, 0);
            return 0;
        }

        const prereqs = validPrereqsFor(project, map);
        const level = prereqs.length === 0 ? 0 : 1 + Math.max(...prereqs.map(getLevel));

        visiting.delete(id);
        levelMemo.set(id, level);
        return level;
    };

    for (const id of RESEARCH_PROJECT_IDS) {
        getLevel(id);
    }
    return levelMemo;
}

/**
 * Left-to-right columns by prerequisite depth; barycenter vertical ordering
 * adapted from Into the Singularity's tech tree layout.
 */
export function calculateTechTreeLayout(
    levelSpacing = 220,
    nodeSpacing = 96,
    paddingX = 80,
    paddingY = 48
): TechTreeLayoutNode[] {
    const map = buildProjectMap();
    const levels = calculateLevels(map);

    const levelGroups: ResearchProjectDef[][] = [];
    for (const id of RESEARCH_PROJECT_IDS) {
        const project = RESEARCH_PROJECTS[id];
        const level = levels.get(id) ?? 0;
        if (!levelGroups[level]) levelGroups[level] = [];
        levelGroups[level].push(project);
    }

    const result: TechTreeLayoutNode[] = [];
    const placed = new Map<ResearchProjectId, { x: number; y: number; level: number }>();

    const sortFallback = (a: ResearchProjectDef, b: ResearchProjectDef) =>
        a.name.localeCompare(b.name);

    for (let level = 0; level < levelGroups.length; level++) {
        const group = levelGroups[level] ?? [];
        const x = paddingX + level * levelSpacing;

        const withBarycenter = group.map(project => {
            const prereqs = validPrereqsFor(project, map);
            const ys = prereqs
                .map(p => placed.get(p)?.y)
                .filter((y): y is number => typeof y === 'number');
            const barycenter = ys.length ? ys.reduce((acc, y) => acc + y, 0) / ys.length : null;
            return { project, barycenter };
        });

        withBarycenter.sort((a, b) => {
            if (a.barycenter !== null && b.barycenter !== null) return a.barycenter - b.barycenter;
            if (a.barycenter !== null) return -1;
            if (b.barycenter !== null) return 1;
            return sortFallback(a.project, b.project);
        });

        for (let i = 0; i < withBarycenter.length; i++) {
            const project = withBarycenter[i].project;
            const y = paddingY + i * nodeSpacing;
            result.push({ project, x, y, level });
            placed.set(project.id, { x, y, level });
        }
    }

    return result;
}

/** Must match TechTreeOverlay node box (translate(-50%,-50%) around layout center). */
export const TECH_TREE_NODE_WIDTH = 128;
export const TECH_TREE_NODE_HEIGHT = 52;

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
