import { redirect } from '@sveltejs/kit';
import {
	get_search_params,
	parse_search,
} from '#lib/server/forms/search_form.ts';
import { api } from '#lib/server/index.ts';
import type { PageServerLoad } from './$types';

const page_size = 25;

export const load: PageServerLoad = async ({ url, locals }) => {
	const { search, issues } = parse_search(url.searchParams, locals.locale);
	const params = get_search_params(search);
	// The filter form submits every field, even empty ones. This keeps the address short.
	if (
		issues.length === 0 &&
		params.toString() !== url.searchParams.toString()
	) {
		redirect(307, params.size > 0 ? `/search?${params}` : '/search');
	}

	const get_page_url = (page: number) =>
		`/search?${get_search_params({ ...search, page })}`;
	const [{ results, total, facets }, choices, participants] = await Promise.all(
		[
			api.search({ ...search, page_size }),
			api.list_choices(),
			api.list_participants(),
		],
	);
	const { page } = search;
	return {
		search,
		issues,
		/** As entered, to show again if there's a problem */
		entered: Object.fromEntries(url.searchParams),
		results,
		total,
		facets,
		choices,
		participants,
		first: (page - 1) * page_size + 1,
		previous_url: page > 1 ? get_page_url(page - 1) : null,
		next_url: page * page_size < total ? get_page_url(page + 1) : null,
	};
};
