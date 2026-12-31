import { api } from '#lib/server/index.ts';
import { get_time_zone } from '#lib/time_zone.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const show_all = url.searchParams.has('all');
	const [priorities, { stages }] = await Promise.all([
		api.list_priorities({
			// The hook only lets signed-in participants get this far.
			participant: locals.participant!.id,
			time_zone: get_time_zone(cookies) ?? 'UTC',
			include_finished: show_all,
		}),
		api.list_choices(),
	]);
	return { show_all, priorities, stages };
};
