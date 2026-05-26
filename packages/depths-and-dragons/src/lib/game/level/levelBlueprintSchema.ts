import { z } from 'zod';

const mapRegionAppearanceSchema = z.enum(['dungeon', 'circle', 'cavern', 'outdoor']);
const mapDirectionSchema = z.enum(['n', 's', 'e', 'w']);
const blueprintEntityKindSchema = z.enum([
    'monster',
    'treasure',
    'trap',
    'puzzle',
    'landmark',
    'secretDoor',
    'tunnel',
    'structure'
]);

export const blueprintRoomSchema = z.object({
    id: z.string(),
    label: z.string(),
    appearance: mapRegionAppearanceSchema,
    x: z.number(),
    y: z.number(),
    widthFt: z.number(),
    heightFt: z.number()
});

export const blueprintConnectionSchema = z.object({
    from: z.string(),
    to: z.string(),
    doorOpen: z.boolean().optional(),
    secret: z.boolean().optional(),
    direction: mapDirectionSchema.optional()
});

export const blueprintEntitySchema = z.object({
    id: z.string(),
    kind: blueprintEntityKindSchema,
    roomId: z.string(),
    label: z.string(),
    count: z.number().optional(),
    entityId: z.string().optional()
});

export const levelBlueprintSchema = z.object({
    levelId: z.string(),
    generatedAt: z.number(),
    seed: z.string(),
    variantId: z.string().optional(),
    mapVersion: z.number().optional(),
    rooms: z.array(blueprintRoomSchema).min(1),
    connections: z.array(blueprintConnectionSchema),
    entities: z.array(blueprintEntitySchema)
});

export const levelBlueprintLlmSchema = z.object({
    rooms: z.array(blueprintRoomSchema).min(1),
    connections: z.array(blueprintConnectionSchema),
    entities: z.array(blueprintEntitySchema)
});

export type LevelBlueprintLlmOutput = z.infer<typeof levelBlueprintLlmSchema>;
