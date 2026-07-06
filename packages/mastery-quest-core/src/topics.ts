import type { SubSkill } from './types';

export interface CuratedTopic {
    id: string;
    label: string;
    category: string;
    subSkills: SubSkill[];
}

export const CURATED_TOPICS: CuratedTopic[] = [
    {
        id: 'arithmetic-integers',
        label: 'Arithmetic with Integers',
        category: 'Mathematics',
        subSkills: [
            {
                id: 'single-digit-addition',
                name: 'Single-digit addition',
                description: 'Adding two single-digit numbers',
                order: 1
            },
            {
                id: 'single-digit-subtraction',
                name: 'Single-digit subtraction',
                description: 'Subtracting single-digit numbers',
                order: 2
            },
            {
                id: 'multi-digit-addition',
                name: 'Multi-digit addition',
                description: 'Addition with carrying',
                order: 3
            },
            {
                id: 'multi-digit-subtraction',
                name: 'Multi-digit subtraction',
                description: 'Subtraction with borrowing',
                order: 4
            },
            {
                id: 'negative-numbers',
                name: 'Negative number concepts',
                description: 'Understanding the number line and negatives',
                order: 5
            },
            {
                id: 'addition-with-negatives',
                name: 'Adding and subtracting negative numbers',
                description: 'Operations involving negative integers',
                order: 6
            },
            {
                id: 'multiplication-basics',
                name: 'Multiplication basics',
                description: 'Single and multi-digit multiplication',
                order: 7
            },
            { id: 'integer-division', name: 'Integer division', description: 'Division with remainders', order: 8 }
        ]
    },
    {
        id: 'fractions-decimals',
        label: 'Fractions & Decimals',
        category: 'Mathematics',
        subSkills: [
            {
                id: 'fraction-concepts',
                name: 'Fraction concepts',
                description: 'Numerator, denominator, and part-of-whole',
                order: 1
            },
            {
                id: 'equivalent-fractions',
                name: 'Equivalent fractions',
                description: 'Simplifying and comparing fractions',
                order: 2
            },
            {
                id: 'fraction-arithmetic',
                name: 'Fraction arithmetic',
                description: 'Adding, subtracting, multiplying, dividing fractions',
                order: 3
            },
            { id: 'decimal-concepts', name: 'Decimal concepts', description: 'Place value in decimals', order: 4 },
            {
                id: 'fraction-decimal-conversion',
                name: 'Fraction/decimal conversion',
                description: 'Converting between fractions and decimals',
                order: 5
            }
        ]
    },
    {
        id: 'linear-equations',
        label: 'Linear Equations',
        category: 'Mathematics',
        subSkills: [
            {
                id: 'variables',
                name: 'Variables and expressions',
                description: 'Understanding variables and algebraic expressions',
                order: 1
            },
            {
                id: 'one-step-equations',
                name: 'One-step equations',
                description: 'Solving equations with one operation',
                order: 2
            },
            {
                id: 'two-step-equations',
                name: 'Two-step equations',
                description: 'Solving equations requiring two operations',
                order: 3
            },
            {
                id: 'multi-step-equations',
                name: 'Multi-step equations',
                description: 'Solving equations with multiple steps and grouping',
                order: 4
            },
            {
                id: 'graphing-linear',
                name: 'Graphing linear equations',
                description: 'Slope, y-intercept, and graphing on a coordinate plane',
                order: 5
            }
        ]
    },
    {
        id: 'html-css-basics',
        label: 'HTML & CSS Basics',
        category: 'Programming',
        subSkills: [
            {
                id: 'html-structure',
                name: 'HTML document structure',
                description: 'DOCTYPE, html, head, body tags',
                order: 1
            },
            { id: 'html-text', name: 'Text elements', description: 'Headings, paragraphs, spans, links', order: 2 },
            {
                id: 'html-lists-tables',
                name: 'Lists and tables',
                description: 'ul, ol, li, table, tr, td elements',
                order: 3
            },
            {
                id: 'css-selectors',
                name: 'CSS selectors',
                description: 'Element, class, id, and combinators',
                order: 4
            },
            {
                id: 'css-box-model',
                name: 'CSS box model',
                description: 'Margin, padding, border, width, height',
                order: 5
            },
            { id: 'css-layout', name: 'CSS layout', description: 'Flexbox and basic positioning', order: 6 }
        ]
    },
    {
        id: 'python-fundamentals',
        label: 'Python Fundamentals',
        category: 'Programming',
        subSkills: [
            {
                id: 'python-variables',
                name: 'Variables and data types',
                description: 'int, float, str, bool assignments',
                order: 1
            },
            {
                id: 'python-operators',
                name: 'Operators and expressions',
                description: 'Arithmetic, comparison, and logical operators',
                order: 2
            },
            { id: 'python-control', name: 'Control flow', description: 'if/elif/else statements', order: 3 },
            { id: 'python-loops', name: 'Loops', description: 'for and while loops, range()', order: 4 },
            { id: 'python-functions', name: 'Functions', description: 'def, parameters, return values', order: 5 },
            {
                id: 'python-lists',
                name: 'Lists and dictionaries',
                description: 'Creating and manipulating collections',
                order: 6
            }
        ]
    },
    {
        id: 'parts-of-speech',
        label: 'Parts of Speech',
        category: 'Language Arts',
        subSkills: [
            { id: 'nouns', name: 'Nouns', description: 'Common, proper, abstract, and collective nouns', order: 1 },
            { id: 'pronouns', name: 'Pronouns', description: 'Personal, possessive, reflexive pronouns', order: 2 },
            { id: 'verbs', name: 'Verbs', description: 'Action verbs, linking verbs, helping verbs', order: 3 },
            { id: 'adjectives', name: 'Adjectives', description: 'Describing words and articles', order: 4 },
            { id: 'adverbs', name: 'Adverbs', description: 'Modifying verbs, adjectives, and other adverbs', order: 5 },
            {
                id: 'prepositions-conjunctions',
                name: 'Prepositions & conjunctions',
                description: 'Connecting words and phrases',
                order: 6
            }
        ]
    },
    {
        id: 'cell-biology',
        label: 'Cell Biology',
        category: 'Science',
        subSkills: [
            { id: 'cell-theory', name: 'Cell theory', description: 'History and principles of cell theory', order: 1 },
            {
                id: 'prokaryotic-eukaryotic',
                name: 'Prokaryotic vs eukaryotic cells',
                description: 'Key differences and examples',
                order: 2
            },
            {
                id: 'cell-membrane',
                name: 'Cell membrane',
                description: 'Structure and selective permeability',
                order: 3
            },
            {
                id: 'organelles',
                name: 'Organelles and their functions',
                description: 'Nucleus, mitochondria, ER, Golgi, ribosomes',
                order: 4
            },
            { id: 'cell-division', name: 'Cell division', description: 'Mitosis phases and purpose', order: 5 }
        ]
    },
    {
        id: 'newtonian-physics',
        label: 'Newtonian Physics',
        category: 'Science',
        subSkills: [
            {
                id: 'motion-kinematics',
                name: 'Kinematics',
                description: 'Displacement, velocity, acceleration',
                order: 1
            },
            {
                id: 'newtons-first',
                name: "Newton's First Law",
                description: 'Inertia and objects at rest or in uniform motion',
                order: 2
            },
            {
                id: 'newtons-second',
                name: "Newton's Second Law",
                description: 'F = ma and calculating force',
                order: 3
            },
            { id: 'newtons-third', name: "Newton's Third Law", description: 'Action-reaction force pairs', order: 4 },
            {
                id: 'gravity-weight',
                name: 'Gravity and weight',
                description: 'Free fall and gravitational acceleration',
                order: 5
            }
        ]
    }
];

export function findCuratedTopic(id: string): CuratedTopic | undefined {
    return CURATED_TOPICS.find(t => t.id === id);
}
