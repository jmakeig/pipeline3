import { error } from '@sveltejs/kit';
import { redirect_to_canonical } from '#lib/server/canonical.ts';
import { api } from '#lib/server/index.ts';
import { get_participant_url } from '#lib/urls.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const person = await api.find_participant(params.participant);
	if (!person) error(404);
	redirect_to_canonical(url, get_participant_url(person));

	const [participation, { stages }] = await Promise.all([
		api.get_participation(person.id),
		api.list_choices(),
	]);
	// `participant` is already whoever is signed in.
	return { person, participation, stages };
};
