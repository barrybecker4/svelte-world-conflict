import {
    CLAUDE_STRUCTURED_MODEL,
    DEFAULT_CLAUDE_NARRATIVE_MODEL
} from '@dnd/game-core/display/chat/claudeModels';
import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';
import { buildNarrativeUserContent } from './narrativeUserContent';
import { parseStructuredResponse } from './parseStructuredResponse';
import { anthropicFetch, anthropicErrorMessage } from './anthropicFetch';

export class ClaudeProvider implements LLMProvider {
    name = 'claude';
    readonly narrativeModel: string;

    constructor(
        private apiKey: string,
        narrativeModel?: string
    ) {
        this.narrativeModel = narrativeModel ?? DEFAULT_CLAUDE_NARRATIVE_MODEL;
    }

    async *streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        const userContent = buildNarrativeUserContent(req);
        const res = await anthropicFetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': this.apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: this.narrativeModel,
                max_tokens: req.maxTokens ?? 4096,
                stream: true,
                system: req.system,
                messages: [{ role: 'user', content: userContent }]
            })
        });
        if (!res.ok) throw new Error(await anthropicErrorMessage(res));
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
        const res = await anthropicFetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': this.apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: CLAUDE_STRUCTURED_MODEL,
                max_tokens: 2048,
                system: req.system,
                messages: [
                    {
                        role: 'user',
                        content: `${req.user}\n\nReturn ONLY valid JSON — no markdown, no commentary. ${req.schemaHint}`
                    },
                    {
                        role: 'assistant',
                        content: '{'
                    }
                ]
            })
        });
        if (!res.ok) throw new Error(await anthropicErrorMessage(res));
        const data = (await res.json()) as { content?: { text?: string }[] };
        // Prepend the prefilled opening brace; the model continues from there
        const text = '{' + (data.content?.[0]?.text ?? '');
        return parseStructuredResponse(text, req.parse);
    }

    async embed(texts: string[]): Promise<number[][]> {
        throw new Error('Use Workers AI for embeddings when using Claude narrative');
    }
}
