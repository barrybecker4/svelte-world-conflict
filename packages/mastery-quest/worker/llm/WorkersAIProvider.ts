import { logger } from 'multiplayer-framework/shared';
import type { MqWorkerEnv } from '../env';
import type { LLMProvider, ResponseChunk, StructuredRequest, TeacherRequest } from './types';
import { normalizeStructuredResponse } from './extractStructuredJson';

export const DEFAULT_MAIN_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const DEFAULT_EVAL_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';
export const DEFAULT_MAX_TOKENS = 1024;

export const WORKERS_AI_AUTH_EXPIRED_MESSAGE =
    'Workers AI session expired (local dev). Restart the session worker (`npm run dev:mastery-quest-session`) or run `npx wrangler login`, then try your action again.';

async function runWorkersAi<T>(ai: Ai, model: string, inputs: object): Promise<T> {
    try {
        return (await ai.run(model, inputs as Record<string, unknown>)) as T;
    } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/error\s+code:\s*1031\b/i.test(message)) throw new Error(WORKERS_AI_AUTH_EXPIRED_MESSAGE);
        throw e instanceof Error ? e : new Error(message);
    }
}

export class WorkersAIProvider implements LLMProvider {
    name = 'workers-ai';
    readonly mainModel: string;
    private readonly evalModel: string;
    private readonly maxTokens: number;

    constructor(
        private ai: Ai,
        env: Pick<MqWorkerEnv, 'WORKERS_AI_MAIN_MODEL' | 'WORKERS_AI_EVAL_MODEL' | 'WORKERS_AI_MAIN_MAX_TOKENS'> = {}
    ) {
        this.mainModel = env.WORKERS_AI_MAIN_MODEL ?? DEFAULT_MAIN_MODEL;
        this.evalModel = env.WORKERS_AI_EVAL_MODEL ?? DEFAULT_EVAL_MODEL;
        const rawMax = env.WORKERS_AI_MAIN_MAX_TOKENS?.trim();
        this.maxTokens = rawMax ? (Number.parseInt(rawMax, 10) || DEFAULT_MAX_TOKENS) : DEFAULT_MAX_TOKENS;
    }

    async *streamResponse(req: TeacherRequest): AsyncIterable<ResponseChunk> {
        const started = Date.now();
        const messages: Array<{ role: string; content: string }> = [
            { role: 'system', content: req.system },
            ...req.history,
            { role: 'user', content: req.userMessage }
        ];
        logger.info('[WorkersAI:MQ] stream_request', {
            model: this.mainModel,
            systemChars: req.system.length,
            historyMessages: req.history.length
        });

        const response = await runWorkersAi<Awaited<ReturnType<Ai['run']>>>(this.ai, this.mainModel, {
            messages,
            stream: true,
            max_tokens: req.maxTokens ?? this.maxTokens,
            repetition_penalty: 1.1
        });
        logger.info('[WorkersAI:MQ] stream_started', { ms: Date.now() - started });

        if (response && typeof (response as unknown as ReadableStream).getReader === 'function') {
            const reader = (response as unknown as ReadableStream).getReader();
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
                        if (chunkCount === 1) logger.info('[WorkersAI:MQ] first_chunk', { ms: Date.now() - started });
                        yield { type: 'text', data: text };
                    }
                }
            }
            if (buffer.trim()) {
                const text = extractStreamText(buffer);
                if (text) yield { type: 'text', data: text };
            }
            logger.info('[WorkersAI:MQ] stream_done', { ms: Date.now() - started, chunkCount });
        } else {
            const text = typeof response === 'string' ? response : JSON.stringify(response);
            yield { type: 'text', data: text };
        }
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const response = await runWorkersAi<Awaited<ReturnType<Ai['run']>>>(this.ai, this.mainModel, {
            messages: [
                { role: 'system', content: req.system },
                {
                    role: 'user',
                    content: `${req.user}\n\nReturn ONLY a single JSON object (double-quoted keys and strings, no markdown). ${req.schemaHint}`
                }
            ],
            max_tokens: 512
        });
        const normalized = normalizeStructuredResponse(response);
        const parsed = req.parse(normalized);
        if (!parsed) throw new Error('Failed to parse structured LLM response');
        return parsed;
    }
}

function extractStreamText(line: string): string {
    const trimmed = line.trim();
    if (!trimmed || trimmed === 'data: [DONE]') return '';
    try {
        if (trimmed.startsWith('{')) {
            const o = JSON.parse(trimmed) as Record<string, unknown>;
            return coerceText(o.response ?? o.text ?? o.content ?? '');
        }
        if (trimmed.startsWith('data:')) {
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') return '';
            const o = JSON.parse(payload) as Record<string, unknown>;
            return coerceText(o.response ?? o.text ?? o.content ?? '');
        }
    } catch {
        return trimmed;
    }
    return '';
}

function coerceText(v: unknown): string {
    if (typeof v === 'string') return v;
    if (typeof v === 'number') return String(v);
    if (Array.isArray(v)) {
        const first = v[0] as Record<string, unknown> | undefined;
        return typeof first?.text === 'string' ? first.text : '';
    }
    return '';
}
