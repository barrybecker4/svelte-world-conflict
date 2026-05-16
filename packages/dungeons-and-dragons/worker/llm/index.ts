import type { DndWorkerEnv } from '../env';
import type { LLMProvider } from './types';
import { WorkersAIProvider } from './WorkersAIProvider';
import { ClaudeProvider } from './ClaudeProvider';
import { OpenAIProvider } from './OpenAIProvider';
import { GeminiProvider } from './GeminiProvider';

export function createLLMProvider(env: DndWorkerEnv): LLMProvider {
    const id = (env.LLM_PROVIDER ?? 'workers-ai').toLowerCase();
    switch (id) {
        case 'claude':
            if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY required');
            return new ClaudeProvider(env.ANTHROPIC_API_KEY);
        case 'openai':
            if (!env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY required');
            return new OpenAIProvider(env.OPENAI_API_KEY);
        case 'gemini':
            if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY required');
            return new GeminiProvider(env.GEMINI_API_KEY);
        default:
            return new WorkersAIProvider(env.AI, env);
    }
}

export function createEmbeddingProvider(env: DndWorkerEnv): LLMProvider {
    const id = (env.EMBEDDING_PROVIDER ?? env.LLM_PROVIDER ?? 'workers-ai').toLowerCase();
    if (id === 'openai' && env.OPENAI_API_KEY) {
        return new OpenAIProvider(env.OPENAI_API_KEY);
    }
    return new WorkersAIProvider(env.AI, env);
}

export type { LLMProvider, NarrativeRequest, RagSnippet } from './types';
