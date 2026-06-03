import { z } from 'zod';

export const compressedSummarySchema = z.object({
    summary: z.string()
});

export type CompressedSummaryResult = z.infer<typeof compressedSummarySchema>;

export function parseCompressedSummary(raw: unknown): CompressedSummaryResult | null {
    const result = compressedSummarySchema.safeParse(raw);
    if (result.success) return result.data;

    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed.startsWith('{')) return null;
        try {
            return parseCompressedSummary(JSON.parse(trimmed));
        } catch {
            return null;
        }
    }

    return null;
}
