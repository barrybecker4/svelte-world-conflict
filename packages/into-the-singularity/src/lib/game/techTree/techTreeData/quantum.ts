import type { TechMilestone } from '../techTreeMilestonesTypes';

export const QUANTUM_TECH_MILESTONES: TechMilestone[] = [
    {
        id: 'quantum_10_qubits',
        name: '10 logical Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 10 logical qubits',
        prerequisites: ['ai_workers_viable'],
        globalProgressEarliestSimulationDay: 140,
        minDaysAfterPrereq: 100,
        difficulty: 21,
        displayOrder: 0,
        licenseTier: 1,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.2 }]
    },
    {
        id: 'quantum_100_qubits',
        name: '100 logical Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 100 logical qubits',
        prerequisites: ['quantum_10_qubits', 'multimodal_agents'],
        minDaysAfterPrereq: 170,
        difficulty: 25,
        displayOrder: 1,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.2 }]
    },
    {
        id: 'quantum_1000_qubits',
        name: '1K Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 1000 qubits',
        prerequisites: ['quantum_100_qubits'],
        minDaysAfterPrereq: 110,
        difficulty: 23,
        displayOrder: 2,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.2 }]
    },
    {
        id: 'quantum_100k_qubits',
        name: '100K logical Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 100,000 logical qubits',
        prerequisites: ['quantum_1000_qubits'],
        minDaysAfterPrereq: 100,
        difficulty: 28,
        displayOrder: 3,
        licenseTier: 2,
        globalProgress: 0,
        effects: [{ type: 'tam_multiply', target: 'semiconductors', factor: 1.5 }]
    },
    {
        id: 'quantum_supremacy',
        name: 'Quantum Supremacy',
        category: 'quantum',
        description: 'Quantum computers achieve supremacy over classical computers',
        prerequisites: ['quantum_100k_qubits'],
        minDaysAfterPrereq: 110,
        difficulty: 27,
        displayOrder: 4,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'organism_teleportation',
        name: 'Organism Teleportation',
        category: 'quantum',
        description: 'Quantum-controlled wormhole channels relocate living matter intact across vast distances',
        prerequisites: ['quantum_supremacy'],
        minDaysAfterPrereq: 135,
        difficulty: 39,
        displayOrder: 5,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    },
    {
        id: 'quantum_billion',
        name: '1B Qubits',
        category: 'quantum',
        description: 'Quantum computers reach 1 billion qubits',
        prerequisites: ['quantum_supremacy'],
        minDaysAfterPrereq: 100,
        difficulty: 23,
        displayOrder: 6,
        licenseTier: 3,
        globalProgress: 0,
        effects: []
    }
];
