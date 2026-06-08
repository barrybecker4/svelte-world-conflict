import type { DndWorkerEnv } from '../env';
import type { LLMProvider } from './types';
import { WorkersAIProvider } from './WorkersAIProvider';
import { ClaudeProvider } from './ClaudeProvider';
import { OpenAIProvider } from './OpenAIProvider';
import { GeminiProvider } from './GeminiProvider';
import { HybridLlmProvider } from './HybridLlmProvider';
import { E2eStubLlmProvider } from './E2eStubLlmProvider';

export type LlmProviderOverrides = {
    narrativeModel?: string;
};

function claudeWithStructuredFallback(
    env: DndWorkerEnv,
    narrativeModel?: string
): LLMProvider {
    if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY required for Claude narrative model');
    const claude = new ClaudeProvider(env.ANTHROPIC_API_KEY, narrativeModel);
    if (env.AI) {
        return new HybridLlmProvider(claude, new WorkersAIProvider(env.AI, env));
    }
    return claude;
}

export function createLLMProvider(
    env: DndWorkerEnv,
    overrides: LlmProviderOverrides = {}
): LLMProvider {
    if (env.E2E_STUB_LLM === 'true') {
        return new E2eStubLlmProvider();
    }

    const narrativeOverride = overrides.narrativeModel?.trim();

    // When the game was created with a Claude model, use Claude regardless of LLM_PROVIDER.
    if (narrativeOverride?.startsWith('claude-')) {
        return claudeWithStructuredFallback(env, narrativeOverride);
    }

    const id = (env.LLM_PROVIDER ?? 'workers-ai').toLowerCase();
    const workersAiEnv =
        narrativeOverride && narrativeOverride.length > 0
            ? { ...env, WORKERS_AI_NARRATIVE_MODEL: narrativeOverride }
            : env;
    switch (id) {
        case 'claude':
            return claudeWithStructuredFallback(env);
        case 'openai':
            if (!env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY required');
            return new OpenAIProvider(env.OPENAI_API_KEY);
        case 'gemini':
            if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY required');
            return new GeminiProvider(env.GEMINI_API_KEY);
        default:
            return new WorkersAIProvider(env.AI, workersAiEnv);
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
