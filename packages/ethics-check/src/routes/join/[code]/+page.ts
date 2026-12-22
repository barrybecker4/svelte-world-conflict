import { redirect } from '@sveltejs/kit';
import { loadRoomEntry } from 'shared-ui';
import type { PageLoad } from './$types';

export const ssr = false;
export const load: PageLoad = event => loadRoomEntry(event, redirect);
