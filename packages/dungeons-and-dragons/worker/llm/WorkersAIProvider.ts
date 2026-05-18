import { logger } from 'multiplayer-framework/shared';
import type { DndWorkerEnv } from '../env';
import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';
import { DM_NARRATIVE_MAX_TOKENS } from '../../src/lib/game/constants';
import { DEFAULT_NARRATIVE_MODEL } from '../../src/lib/game/modelLabel';
import { coerceToNarrativeText } from './coerceNarrativeText';
import { extractStructuredPayload } from './extractStructuredJson';
import { parseStructuredResponse } from './parseStructuredResponse';
import { StructuredLlmParseError } from './structuredLlmDebug';
import { bookkeepingParseFailureReason } from '../../src/lib/game/bookkeeping';

export { DEFAULT_NARRATIVE_MODEL };
export const DEFAULT_STRUCTURED_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';
export const DEFAULT_EMBED_MODEL = '@cf/baai/bge-m3';

export function resolveWorkersAiModels(env: Pick<
    DndWorkerEnv,
    'WORKERS_AI_NARRATIVE_MODEL' | 'WORKERS_AI_STRUCTURED_MODEL' | 'WORKERS_AI_EMBED_MODEL'
>): { narrative: string; structured: string; embed: string } {
    return {
        narrative: env.WORKERS_AI_NARRATIVE_MODEL ?? DEFAULT_NARRATIVE_MODEL,
        structured: env.WORKERS_AI_STRUCTURED_MODEL ?? DEFAULT_STRUCTURED_MODEL,
        embed: env.WORKERS_AI_EMBED_MODEL ?? DEFAULT_EMBED_MODEL
    };
}

export function resolveNarrativeMaxTokens(
    env: Pick<DndWorkerEnv, 'WORKERS_AI_NARRATIVE_MAX_TOKENS'> = {}
): number {
    const raw = env.WORKERS_AI_NARRATIVE_MAX_TOKENS?.trim();
    if (raw) {
        const n = Number.parseInt(raw, 10);
        if (Number.isFinite(n) && n > 0) return n;
    }
    return DM_NARRATIVE_MAX_TOKENS;
}

export class WorkersAIProvider implements LLMProvider {
    name = 'workers-ai';
    readonly narrativeModel: string;
    private readonly models: ReturnType<typeof resolveWorkersAiModels>;

    private readonly narrativeMaxTokens: number;

    constructor(
        private ai: Ai,
        env: Pick<
            DndWorkerEnv,
            | 'WORKERS_AI_NARRATIVE_MODEL'
            | 'WORKERS_AI_STRUCTURED_MODEL'
            | 'WORKERS_AI_EMBED_MODEL'
            | 'WORKERS_AI_NARRATIVE_MAX_TOKENS'
        > = {}
    ) {
        this.models = resolveWorkersAiModels(env);
        this.narrativeModel = this.models.narrative;
        this.narrativeMaxTokens = resolveNarrativeMaxTokens(env);
    }

    async *streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        const userContent = buildUserContent(req);
        const started = Date.now();
        logger.info('[WorkersAI] narrative_request', {
            model: this.models.narrative,
            systemChars: req.system.length,
            userChars: userContent.length,
            historyMessages: req.history.length,
            turnMessages: req.userBatch.length
        });
        const response = await this.ai.run(this.models.narrative, {
            messages: [
                { role: 'system', content: req.system },
                { role: 'user', content: userContent }
            ],
            stream: true,
            max_tokens: this.narrativeMaxTokens
        });
        logger.info('[WorkersAI] narrative_response_started', { ms: Date.now() - started });

        if (response && typeof (response as ReadableStream).getReader === 'function') {
            const reader = (response as ReadableStream).getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let chunkCount = 0;
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const line of lines) {
                    const text = extractStreamText(line);
                    if (text) {
                        chunkCount++;
                        if (chunkCount === 1) {
                            logger.info('[WorkersAI] narrative_first_chunk', { ms: Date.now() - started });
                        }
                        yield { type: 'text', data: text };
                    }
                }
            }
            if (buffer.trim()) {
                const text = extractStreamText(buffer);
                if (text) yield { type: 'text', data: text };
            }
            logger.info('[WorkersAI] narrative_stream_done', { ms: Date.now() - started, chunkCount });
        } else {
            logger.info('[WorkersAI] narrative_non_stream_response', { ms: Date.now() - started });
            const text = typeof response === 'string' ? response : JSON.stringify(response);
            yield { type: 'text', data: text };
        }
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const response = await this.ai.run(this.models.structured, {
            messages: [
                { role: 'system', content: req.system },
                {
                    role: 'user',
                    content: `${req.user}\n\nReturn ONLY a single JSON object (double-quoted keys and strings, no markdown). ${req.schemaHint}`
                }
            ],
            max_tokens: 1024
        });
        try {
            return parseStructuredResponse(response, req.parse);
        } catch (e) {
            if (e instanceof StructuredLlmParseError && e.message === 'Failed to parse structured LLM response') {
                const json = extractStructuredPayload(response);
                const zodDetail = bookkeepingParseFailureReason(json);
                const suffix = zodDetail ? `: ${zodDetail}` : formatParseHint(json);
                throw new StructuredLlmParseError(
                    `Failed to parse structured LLM response${suffix}`,
                    e.debug
                );
            }
            throw e;
        }
    }

    async embed(texts: string[]): Promise<number[][]> {
        const results: number[][] = [];
        for (const text of texts) {
            const out = await this.ai.run(this.models.embed, { text: [text] });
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
            const o = JSON.parse(trimmed) as Record<string, unknown>;
            return coerceToNarrativeText(o.response ?? o.text ?? o.content ?? '');
        }
        if (trimmed.startsWith('data:')) {
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') return '';
            const o = JSON.parse(payload) as Record<string, unknown>;
            return coerceToNarrativeText(o.response ?? o.text ?? o.content ?? '');
        }
    } catch {
        return trimmed;
    }
    return '';
}

function formatParseHint(json: unknown): string {
    if (!json || typeof json !== 'object') return '';
    const preview = JSON.stringify(json).slice(0, 200);
    return ` (payload: ${preview}${preview.length >= 200 ? '…' : ''})`;
}
