import { CURATED_TOPICS, type CuratedTopic } from './topics/catalog';

export type { CuratedTopic };
export { CURATED_TOPICS };

export function findCuratedTopic(id: string): CuratedTopic | undefined {
    return CURATED_TOPICS.find(t => t.id === id);
}
