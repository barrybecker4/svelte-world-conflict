import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authContextToMeBody } from 'multiplayer-framework/server';

export const GET: RequestHandler = async ({ locals }) => {
    return json(
        authContextToMeBody({
            user: locals.user,
            entitlement: locals.entitlement,
            isEntitled: locals.isEntitled
        })
    );
};
