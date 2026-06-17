export interface TeacherRequest {
    system: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    userMessage: string;
    maxTokens?: number;
}

export interface ResponseChunk {
    type: 'text' | 'done';
    data: string;
}

export interface StructuredRequest<T> {
    system: string;
    user: string;
    schemaHint: string;
    parse: (raw: unknown) => T | null;
}

export interface LLMProvider {
    name: string;
    mainModel: string;
    streamResponse(req: TeacherRequest): AsyncIterable<ResponseChunk>;
    generateStructured<T>(req: StructuredRequest<T>): Promise<T>;
}
