import { error, redirect } from '@sveltejs/kit';
import { api } from '#lib/server/index.ts';
import { get_event_anchor, get_event_page_url } from '#lib/urls.ts';
import type { PageServerLoad } from './$types';

/** An event doesn't have its own page. This opens the timeline that it's in. */
export const load: PageServerLoad = async ({ params }) => {
	const event = await api.get_event(params.id);
	if (!event) error(404);
	redirect(307, `${get_event_page_url(event)}#${get_event_anchor(event.id)}`);
};
