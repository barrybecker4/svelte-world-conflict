// Tech tree layout calculation

import type { TechMilestone } from './techTreeMilestones';

function validPrereqsFor(m: TechMilestone, milestoneMap: Map<string, TechMilestone>): string[] {
    return m.prerequisites.filter(p => p !== m.id && milestoneMap.has(p));
}

function buildMilestoneMap(milestones: TechMilestone[]): Map<string, TechMilestone> {
    const milestoneMap = new Map<string, TechMilestone>();
    for (const m of milestones) milestoneMap.set(m.id, m);
    return milestoneMap;
}

/**
 * Calculate milestone dependency levels
 */
function calculateMilestoneLevels(
    milestones: TechMilestone[],
    milestoneMap: Map<string, TechMilestone>
): Map<string, number> {
    const levelMemo = new Map<string, number>();
    const visiting = new Set<string>();

    const getLevel = (id: string): number => {
        const cached = levelMemo.get(id);
        if (cached !== undefined) return cached;

        // Cycle guard: if bad data creates a cycle, treat as root.
        if (visiting.has(id)) return 0;
        visiting.add(id);

        const m = milestoneMap.get(id);
        if (!m) {
            visiting.delete(id);
            levelMemo.set(id, 0);
            return 0;
        }

        const prereqs = validPrereqsFor(m, milestoneMap);
        const level = prereqs.length === 0 ? 0 : 1 + Math.max(...prereqs.map(getLevel));

        visiting.delete(id);
        levelMemo.set(id, level);
        return level;
    };

    for (const m of milestones) {
        getLevel(m.id);
    }

    return levelMemo;
}

/**
 * Position milestones within levels
 */
function positionMilestones(
    milestones: TechMilestone[],
    levels: Map<string, number>,
    milestoneMap: Map<string, TechMilestone>
): Array<{ milestone: TechMilestone; x: number; y: number; level: number }> {
    // Group milestones by level
    const levelGroups: TechMilestone[][] = [];
    for (const m of milestones) {
        const level = levels.get(m.id) || 0;
        if (!levelGroups[level]) levelGroups[level] = [];
        levelGroups[level].push(m);
    }

    // Layout constants
    const levelSpacing = 300; // Horizontal spacing between levels (columns)
    const nodeSpacing = 180; // Vertical spacing between nodes within a level
    const paddingX = 150;
    const paddingY = 150;

    const sortFallback = (a: TechMilestone, b: TechMilestone) => {
        if (a.baseUnlockYear !== b.baseUnlockYear) return a.baseUnlockYear - b.baseUnlockYear;
        if (a.category !== b.category) return a.category.localeCompare(b.category);
        return a.name.localeCompare(b.name);
    };

    const result: Array<{ milestone: TechMilestone; x: number; y: number; level: number }> = [];
    const placed = new Map<string, { x: number; y: number; level: number }>();

    // Dependency-aware vertical ordering (simple barycenter heuristic):
    // within each column, sort by the average Y position of already-placed prerequisites.
    for (let level = 0; level < levelGroups.length; level++) {
        const levelMilestones = levelGroups[level] ?? [];
        const x = paddingX + level * levelSpacing;

        const withBarycenter = levelMilestones.map(m => {
            const prereqs = validPrereqsFor(m, milestoneMap);
            const ys = prereqs.map(p => placed.get(p)?.y).filter((y): y is number => typeof y === 'number');
            const barycenter = ys.length ? ys.reduce((acc, y) => acc + y, 0) / ys.length : null;
            return { m, barycenter };
        });

        withBarycenter.sort((a, b) => {
            if (a.barycenter !== null && b.barycenter !== null) return a.barycenter - b.barycenter;
            if (a.barycenter !== null) return -1;
            if (b.barycenter !== null) return 1;
            return sortFallback(a.m, b.m);
        });

        for (let i = 0; i < withBarycenter.length; i++) {
            const milestone = withBarycenter[i].m;
            const y = paddingY + i * nodeSpacing;
            result.push({ milestone, x, y, level });
            placed.set(milestone.id, { x, y, level });
        }
    }

    return result;
}

/**
 * Calculate layout positions for tech tree nodes
 * Returns nodes with x, y coordinates and level (depth)
 */
export function calculateTechTreeLayout(
    milestones: TechMilestone[]
): Array<{ milestone: TechMilestone; x: number; y: number; level: number }> {
    const milestoneMap = buildMilestoneMap(milestones);
    const levels = calculateMilestoneLevels(milestones, milestoneMap);
    return positionMilestones(milestones, levels, milestoneMap);
}
