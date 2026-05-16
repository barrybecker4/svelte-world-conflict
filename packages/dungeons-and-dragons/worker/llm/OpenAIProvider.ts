import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

const NARRATIVE_MODEL = 'gpt-4o';

export class OpenAIProvider implements LLMProvider {
    name = 'openai';
    readonly narrativeModel = NARRATIVE_MODEL;

    constructor(private apiKey: string) {}

    async *streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        const userContent = buildUserContent(req);
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${this.apiKey}`
            },
            body: JSON.stringify({
                model: NARRATIVE_MODEL,
                stream: true,
                messages: [
                    { role: 'system', content: req.system },
                    { role: 'user', content: userContent }
                ]
            })
        });
        if (!res.ok) throw new Error(`OpenAI API error: ${res.status}`);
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
                    const delta = evt.choices?.[0]?.delta?.content;
                    if (delta) yield { type: 'text', data: delta };
                } catch {
                    /* skip */
                }
            }
        }
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${this.apiKey}`
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: req.system },
                    {
                        role: 'user',
                        content: `${req.user}\n\nReturn ONLY valid JSON. ${req.schemaHint}`
                    }
                ]
            })
        });
        if (!res.ok) throw new Error(`OpenAI API error: ${res.status}`);
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const text = data.choices?.[0]?.message?.content ?? '';
        const json = extractJson(text);
        const parsed = req.parse(json);
        if (!parsed) throw new Error('Failed to parse structured response');
        return parsed;
    }

    async embed(texts: string[]): Promise<number[][]> {
        const res = await fetch('https://api.openai.com/v1/embeddings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${this.apiKey}`
            },
            body: JSON.stringify({ model: 'text-embedding-3-small', input: texts })
        });
        if (!res.ok) throw new Error(`OpenAI embeddings error: ${res.status}`);
        const data = (await res.json()) as { data?: { embedding: number[] }[] };
        return (data.data ?? []).map((d) => d.embedding);
    }
}

function buildUserContent(req: NarrativeRequest): string {
    const rules = req.rules.map((r) => `[${r.section}] ${r.text}`).join('\n');
    const history = req.history.map((m) => `${m.authorSlot}: ${m.text}`).join('\n');
    const batch = req.userBatch.map((m) => `${m.authorSlot}: ${m.text}`).join('\n');
    return `Rules:\n${rules}\n\nChat:\n${history}\n\nTurn:\n${batch}`;
}

function extractJson(text: string): unknown {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON in response');
    return JSON.parse(match[0]);
}
