import { z } from 'zod';

const mapRegionAppearanceSchema = z.enum(['dungeon', 'circle', 'cavern', 'outdoor']);
const mapLandmarkKindSchema = z.enum(['ravine', 'tree', 'water', 'stairs']);
const mapDirectionSchema = z.enum(['n', 's', 'e', 'w']);
const levelKindSchema = z.enum(['outdoor', 'town', 'dungeon']);
const connectionTypeSchema = z.enum(['door', 'open', 'secret', 'stairs']);
const transitionDirectionSchema = z.enum(['up', 'down', 'enter', 'exit']);

export const levelDefinitionSchema = z.object({
    id: z.string(),
    label: z.string(),
    kind: levelKindSchema,
    startingRoomId: z.string(),
    feetPerSquare: z.number().optional()
});

export const requiredRoomSchema = z.object({
    levelId: z.string(),
    roomId: z.string(),
    label: z.string(),
    appearance: mapRegionAppearanceSchema,
    widthFt: z.number(),
    heightFt: z.number().optional(),
    diameterFt: z.number().optional(),
    optional: z.boolean().optional()
});

export const requiredAdjacencySchema = z.object({
    levelId: z.string(),
    from: z.string(),
    to: z.string(),
    connectionType: connectionTypeSchema.optional(),
    direction: mapDirectionSchema.optional(),
    passable: z.boolean().optional(),
    doorOpen: z.boolean().optional()
});

export const requiredLandmarkSchema = z.object({
    levelId: z.string(),
    roomId: z.string(),
    kind: mapLandmarkKindSchema,
    orientation: z.enum(['ns', 'ew']).optional()
});

export const levelTransitionSchema = z.object({
    fromLevelId: z.string(),
    fromRoomId: z.string(),
    toLevelId: z.string(),
    toRoomId: z.string(),
    direction: transitionDirectionSchema.optional(),
    label: z.string().optional()
});

export const contentBudgetSchema = z.object({
    minMonsters: z.number().optional(),
    maxMonsters: z.number().optional(),
    minTraps: z.number().optional(),
    maxTraps: z.number().optional(),
    minTreasure: z.number().optional(),
    maxTreasure: z.number().optional(),
    minPuzzles: z.number().optional(),
    maxPuzzles: z.number().optional()
});

export const scenarioLevelConstraintsSchema = z.object({
    schemaVersion: z.literal(1),
    scenarioId: z.string(),
    levels: z.array(levelDefinitionSchema).min(1),
    requiredRooms: z.array(requiredRoomSchema).min(1),
    requiredAdjacencies: z.array(requiredAdjacencySchema),
    requiredLandmarks: z.array(requiredLandmarkSchema).optional(),
    levelTransitions: z.array(levelTransitionSchema),
    contentBudgets: z.record(contentBudgetSchema).optional()
});
