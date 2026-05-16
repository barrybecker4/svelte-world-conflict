import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

const NARRATIVE_MODEL = 'gemini-1.5-pro';

export class GeminiProvider implements LLMProvider {
    name = 'gemini';
    readonly narrativeModel = NARRATIVE_MODEL;

    constructor(private apiKey: string) {}

    async *streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        const userContent = buildUserContent(req);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:streamGenerateContent?key=${this.apiKey}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: req.system }] },
                contents: [{ role: 'user', parts: [{ text: userContent }] }]
            })
        });
        if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
        const text = await res.text();
        const chunks = text.split('\n').filter(Boolean);
        for (const chunk of chunks) {
            try {
                const o = JSON.parse(chunk);
                const part = o.candidates?.[0]?.content?.parts?.[0]?.text;
                if (part) yield { type: 'text', data: part };
            } catch {
                if (chunk.trim()) yield { type: 'text', data: chunk };
            }
        }
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${this.apiKey}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: req.system }] },
                contents: [
                    {
                        role: 'user',
                        parts: [{ text: `${req.user}\n\nReturn ONLY valid JSON. ${req.schemaHint}` }]
                    }
                ]
            })
        });
        if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
        const data = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        const json = extractJson(text);
        const parsed = req.parse(json);
        if (!parsed) throw new Error('Failed to parse structured response');
        return parsed;
    }

    async embed(texts: string[]): Promise<number[][]> {
        throw new Error('Use Workers AI for embeddings when using Gemini narrative');
    }
}

function buildUserContent(req: NarrativeRequest): string {
    const rules = req.rules.map((r) => r.text).join('\n');
    const history = req.history.map((m) => `${m.authorSlot}: ${m.text}`).join('\n');
    const batch = req.userBatch.map((m) => `${m.authorSlot}: ${m.text}`).join('\n');
    return `Rules:\n${rules}\n\nChat:\n${history}\n\nTurn:\n${batch}`;
}

function extractJson(text: string): unknown {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON in response');
    return JSON.parse(match[0]);
}
