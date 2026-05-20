import { describe, it, expect } from 'vitest';
import { consumeNarrativeStream } from './consumeNarrativeStream';
import type { NarrativeChunk } from './llm/types';

async function* chunks(parts: string[]): AsyncGenerator<NarrativeChunk> {
    for (const data of parts) {
        yield { type: 'text', data };
    }
}

describe('consumeNarrativeStream', () => {
    it('concatenates text and calls onText', async () => {
        const received: string[] = [];
        const narrative = await consumeNarrativeStream('g1', chunks(['hello ', 'world']), {
            firstTokenMs: 5000,
            totalMs: 10_000,
            onText: (t) => received.push(t)
        });
        expect(narrative).toBe('hello world');
        expect(received).toEqual(['hello ', 'world']);
    });

    it('coerces non-string chunk data', async () => {
        async function* objectChunks(): AsyncGenerator<NarrativeChunk> {
            yield { type: 'text', data: { response: 'hi' } as unknown as string };
        }
        const narrative = await consumeNarrativeStream('g1', objectChunks(), {
            firstTokenMs: 5000,
            totalMs: 10_000,
            onText: () => {}
        });
        expect(narrative).toBe('hi');
    });

    it('keeps streaming through a trailing space before the image tag', async () => {
        const narrative = await consumeNarrativeStream(
            'g1',
            chunks(['The hall opens.\n\n', '<IMAGE>{"prompt":"torchlit hall"}</IMAGE>']),
            {
                firstTokenMs: 5000,
                totalMs: 10_000,
                onText: () => {}
            }
        );
        expect(narrative).toContain('<IMAGE>');
        expect(narrative).toContain('torchlit hall');
    });

    it('times out when first token never arrives', async () => {
        async function* slow(): AsyncGenerator<NarrativeChunk> {
            await new Promise((r) => setTimeout(r, 200));
            yield { type: 'text', data: 'late' };
        }
        await expect(
            consumeNarrativeStream('g1', slow(), {
                firstTokenMs: 50,
                totalMs: 5000,
                onText: () => {}
            })
        ).rejects.toThrow(/first token timed out/i);
    });
});
