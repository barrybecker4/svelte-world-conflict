export const SUB_SKILL_SCHEMA_HINT = `Return a JSON object with a single "subSkills" array. Each element: { "id": string (snake_case), "name": string (short, <=40 chars), "description": string (1 sentence), "order": number (1-based) }. Example: { "subSkills": [{ "id": "addition_basics", "name": "Basic addition", "description": "Adding single-digit numbers", "order": 1 }] }`;

export function buildSubSkillGenerationSystem(): string {
    return `You are a curriculum expert. Given a topic, generate an ordered list of 3–9 sub-skills that a student must master to achieve overall mastery of that topic.

Rules:
- 3 sub-skills for very narrow topics, up to 9 for broad topics
- Order them from prerequisite to advanced (order=1 is taught first)
- Each id must be unique snake_case
- Keep names short and student-friendly
- Descriptions are one clear sentence
- Cover the full scope implied by the topic (e.g. "integers" implies negative numbers)
- Return ONLY the JSON object, no other text`;
}

export function buildSubSkillGenerationUser(topic: string): string {
    return `Generate the ordered list of sub-skills to master for this topic: "${topic}"`;
}
