import { error } from '@sveltejs/kit';
import { api } from '#lib/server/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const event = await api.get_event(params.id);
	if (!event) error(404);
	return { event, was_added: url.searchParams.has('added') };
};
