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

export interface TechTreeEdge {
    fromId: ResearchProjectId;
    toId: ResearchProjectId;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
}

export function techTreeEdges(nodes: TechTreeLayoutNode[]): TechTreeEdge[] {
    const byId = new Map(nodes.map(n => [n.project.id, n]));
    const edges: TechTreeEdge[] = [];
    for (const node of nodes) {
        for (const req of node.project.requires) {
            const parent = byId.get(req);
            if (!parent) continue;
            edges.push({
                fromId: req,
                toId: node.project.id,
                fromX: parent.x,
                fromY: parent.y,
                toX: node.x,
                toY: node.y
            });
        }
    }
    return edges;
}
