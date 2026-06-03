import { z } from 'zod';

export const visualEntityDeltaSchema = z.object({
    id: z.string(),
    label: z.string(),
    appearance: z.string()
});
