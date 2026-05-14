// Aggregated policy catalog (per-milestone modules in ./questions/data/)

import { POLICY_QUESTIONS_BTC_MONETARY_FRAMEWORK } from './questions/data/btc_monetary_framework';
import { POLICY_QUESTIONS_ADVANCED_LLMS } from './questions/data/advanced_llms';
import { POLICY_QUESTIONS_AI_WORKERS_VIABLE } from './questions/data/ai_workers_viable';
import { POLICY_QUESTIONS_PROTO_AGI } from './questions/data/proto_agi';
import { POLICY_QUESTIONS_AGI } from './questions/data/agi';
import { POLICY_QUESTIONS_HUMANOID_1_PER_1000 } from './questions/data/humanoid_1_per_1000';
import { POLICY_QUESTIONS_HUMANOID_1_PER_100 } from './questions/data/humanoid_1_per_100';
import { POLICY_QUESTIONS_HUMANOID_1_PER_10 } from './questions/data/humanoid_1_per_10';
import { POLICY_QUESTIONS_HUMANOID_1_PER_1 } from './questions/data/humanoid_1_per_1';
import { POLICY_QUESTIONS_fusion_1_percent } from './questions/data/fusion_1_percent';
import { POLICY_QUESTIONS_FUSION_10_PERCENT } from './questions/data/fusion_10_percent';
import { POLICY_QUESTIONS_GENE_EDITING_DISEASES } from './questions/data/gene_editing_diseases';
import { POLICY_QUESTIONS_GENE_EDITING_MANY_DISEASES } from './questions/data/gene_editing_many_diseases';
import { POLICY_QUESTIONS_CANCER_CURED } from './questions/data/cancer_cured';
import { POLICY_QUESTIONS_CONSUMER_BCI } from './questions/data/consumer_bci';
import { POLICY_QUESTIONS_COGNITIVE_ENHANCEMENT } from './questions/data/cognitive_enhancement';
import { POLICY_QUESTIONS_QUANTUM_10_QUBITS } from './questions/data/quantum_10_qubits';
import { POLICY_QUESTIONS_QUANTUM_100_QUBITS } from './questions/data/quantum_100_qubits';
import { POLICY_QUESTIONS_MARS_LANDING } from './questions/data/mars_landing';
import { POLICY_QUESTIONS_MARS_COLONY } from './questions/data/mars_colony';
import { POLICY_QUESTIONS_MARS_TERRAFORMING } from './questions/data/mars_terraforming';

export const POLICY_QUESTIONS = [
    ...POLICY_QUESTIONS_BTC_MONETARY_FRAMEWORK,
    ...POLICY_QUESTIONS_ADVANCED_LLMS,
    ...POLICY_QUESTIONS_AI_WORKERS_VIABLE,
    ...POLICY_QUESTIONS_PROTO_AGI,
    ...POLICY_QUESTIONS_AGI,
    ...POLICY_QUESTIONS_HUMANOID_1_PER_1000,
    ...POLICY_QUESTIONS_HUMANOID_1_PER_100,
    ...POLICY_QUESTIONS_HUMANOID_1_PER_10,
    ...POLICY_QUESTIONS_HUMANOID_1_PER_1,
    ...POLICY_QUESTIONS_fusion_1_percent,
    ...POLICY_QUESTIONS_FUSION_10_PERCENT,
    ...POLICY_QUESTIONS_GENE_EDITING_DISEASES,
    ...POLICY_QUESTIONS_GENE_EDITING_MANY_DISEASES,
    ...POLICY_QUESTIONS_CANCER_CURED,
    ...POLICY_QUESTIONS_CONSUMER_BCI,
    ...POLICY_QUESTIONS_COGNITIVE_ENHANCEMENT,
    ...POLICY_QUESTIONS_QUANTUM_10_QUBITS,
    ...POLICY_QUESTIONS_QUANTUM_100_QUBITS,
    ...POLICY_QUESTIONS_MARS_LANDING,
    ...POLICY_QUESTIONS_MARS_COLONY,
    ...POLICY_QUESTIONS_MARS_TERRAFORMING
];
