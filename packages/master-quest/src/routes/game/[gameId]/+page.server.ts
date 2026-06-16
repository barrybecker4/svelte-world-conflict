import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ platform }) => {
    return {
        sessionWorkerUrl: platform?.env?.SESSION_WORKER_URL ?? 'http://127.0.0.1:8790'
    };
};
