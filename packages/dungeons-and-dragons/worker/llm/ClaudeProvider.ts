import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

const NARRATIVE_MODEL = 'claude-sonnet-4-20250514';
const STRUCTURED_MODEL = 'claude-3-5-haiku-20241022';

export class ClaudeProvider implements LLMProvider {
    name = 'claude';
    readonly narrativeModel = NARRATIVE_MODEL;

    constructor(private apiKey: string) {}

    async *streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        const userContent = buildUserContent(req);
        const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': this.apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: NARRATIVE_MODEL,
                max_tokens: 4096,
                stream: true,
                system: req.system,
                messages: [{ role: 'user', content: userContent }]
            })
        });
        if (!res.ok) throw new Error(`Claude API error: ${res.status}`);
        const reader = res.body?.getReader();
        if (!reader) throw new Error('No response body');
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
                if (!line.startsWith('data:')) continue;
                const payload = line.slice(5).trim();
                if (payload === '[DONE]') continue;
                try {
                    const evt = JSON.parse(payload);
                    if (evt.type === 'content_block_delta' && evt.delta?.text) {
                        yield { type: 'text', data: evt.delta.text };
                    }
                } catch {
                    /* skip */
                }
            }
        }
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': this.apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: STRUCTURED_MODEL,
                max_tokens: 2048,
                system: req.system,
                messages: [
                    {
                        role: 'user',
                        content: `${req.user}\n\nReturn ONLY valid JSON. ${req.schemaHint}`
                    }
                ]
            })
        });
        if (!res.ok) throw new Error(`Claude API error: ${res.status}`);
        const data = (await res.json()) as { content?: { text?: string }[] };
        const text = data.content?.[0]?.text ?? '';
        const json = extractJson(text);
        const parsed = req.parse(json);
        if (!parsed) throw new Error('Failed to parse structured response');
        return parsed;
    }

    async embed(texts: string[]): Promise<number[][]> {
        throw new Error('Use Workers AI for embeddings when using Claude narrative');
    }
}

function buildUserContent(req: NarrativeRequest): string {
    const rules = req.rules.map((r) => `[SRD ${r.section}]\n${r.text}`).join('\n\n');
    const history = req.history.map((m) => `[${m.authorSlot}] ${m.text}`).join('\n');
    const batch = req.userBatch.map((m) => `[${m.authorSlot}] ${m.text}`).join('\n');
    return `RULES:\n${rules}\n\nCHAT:\n${history}\n\nTURN:\n${batch}`;
}

function extractJson(text: string): unknown {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON in response');
    return JSON.parse(match[0]);
}
