import type { MqWorkerEnv } from '../env';
import type { LLMProvider } from './types';
import { WorkersAIProvider } from './WorkersAIProvider';

export function createLLMProvider(env: MqWorkerEnv): LLMProvider {
    return new WorkersAIProvider(env.AI, env);
}

export type { LLMProvider, TeacherRequest, ResponseChunk, StructuredRequest } from './types';
