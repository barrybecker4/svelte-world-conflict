import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

const NARRATIVE_MODEL = '@cf/meta/llama-3.3-70b-instruct';
const STRUCTURED_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const EMBED_MODEL = '@cf/baai/bge-m3';

export class WorkersAIProvider implements LLMProvider {
    name = 'workers-ai';

    constructor(private ai: Ai) {}

    async *streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        const userContent = buildUserContent(req);
        const response = await this.ai.run(NARRATIVE_MODEL, {
            messages: [
                { role: 'system', content: req.system },
                { role: 'user', content: userContent }
            ],
            stream: true
        });

        if (response && typeof (response as ReadableStream).getReader === 'function') {
            const reader = (response as ReadableStream).getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const line of lines) {
                    const text = extractStreamText(line);
                    if (text) yield { type: 'text', data: text };
                }
            }
            if (buffer.trim()) {
                const text = extractStreamText(buffer);
                if (text) yield { type: 'text', data: text };
            }
        } else {
            const text = typeof response === 'string' ? response : JSON.stringify(response);
            yield { type: 'text', data: text };
        }
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const response = await this.ai.run(STRUCTURED_MODEL, {
            messages: [
                { role: 'system', content: req.system },
                { role: 'user', content: `${req.user}\n\nReturn ONLY valid JSON. ${req.schemaHint}` }
            ]
        });
        const text = typeof response === 'string' ? response : JSON.stringify(response);
        const json = extractJson(text);
        const parsed = req.parse(json);
        if (!parsed) throw new Error('Failed to parse structured LLM response');
        return parsed;
    }

    async embed(texts: string[]): Promise<number[][]> {
        const results: number[][] = [];
        for (const text of texts) {
            const out = await this.ai.run(EMBED_MODEL, { text: [text] });
            const vec = (out as { data?: number[][] })?.data?.[0];
            if (!vec) throw new Error('Embedding failed');
            results.push(vec);
        }
        return results;
    }
}

function buildUserContent(req: NarrativeRequest): string {
    const rules = req.rules.map((r) => `[SRD ${r.section}]\n${r.text}`).join('\n\n');
    const history = req.history.map(formatChat).join('\n');
    const batch = req.userBatch.map(formatChat).join('\n');
    return `RELEVANT RULES:\n${rules}\n\nRECENT CHAT:\n${history}\n\nPLAYER TURN(S):\n${batch}`;
}

function formatChat(m: { authorSlot: number | 'DM'; kind: string; text: string }): string {
    const who = m.authorSlot === 'DM' ? 'DM' : `Player ${m.authorSlot}`;
    return `[${who} / ${m.kind}] ${m.text}`;
}

function extractStreamText(line: string): string {
    const trimmed = line.trim();
    if (!trimmed || trimmed === 'data: [DONE]') return '';
    try {
        if (trimmed.startsWith('{')) {
            const o = JSON.parse(trimmed);
            return o.response ?? o.text ?? '';
        }
        if (trimmed.startsWith('data:')) {
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') return '';
            const o = JSON.parse(payload);
            return o.response ?? o.text ?? '';
        }
    } catch {
        return trimmed;
    }
    return '';
}

function extractJson(text: string): unknown {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON in response');
    return JSON.parse(match[0]);
}
